require('dotenv').config();
const mongoose = require('mongoose');
const ServiceCatalog = require('../models/ServiceCatalog.model');
const { getDocumentChecklist } = require('../utils/documentChecklist');

const charter = 'https://www.nawagaththegama.ds.gov.lk/index.php/en/';
const drp = 'https://drp.gov.lk/en/normal.php';
const mfa = 'https://www.mfa.gov.lk/en/grama-niladari-certificates';
const service = (key, documentType, category, en, si, ta, extra = {}) => ({
  key, documentType, category,
  translations: {
    en: { name: en, gnRole: extra.role || 'GN officer reviews the application.' },
    si: { name: si, gnRole: extra.roleSi || (extra.issuesGnCertificate === false
      ? 'ග්‍රාම නිලධාරියා අයදුම්පත සමාලෝචනය කර නිර්දේශ කරයි. අවසන් ලේඛනය අදාළ බලධාරියා නිකුත් කරයි.'
      : 'ග්‍රාම නිලධාරියා අයදුම්පත සමාලෝචනය කරයි.') },
    ta: { name: ta, gnRole: extra.roleTa || (extra.issuesGnCertificate === false
      ? 'கிராம அலுவலர் விண்ணப்பத்தை சரிபார்த்து பரிந்துரைக்கிறார். இறுதி ஆவணத்தை உரிய அதிகார அமைப்பு வழங்குகிறது.'
      : 'கிராம அலுவலர் விண்ணப்பத்தை பரிசீலிக்கிறார்.') },
  },
  checklist: extra.checklist || getDocumentChecklist(documentType)?.items || [],
  sourceUrl: extra.sourceUrl || charter,
  finalAuthority: extra.finalAuthority || 'Grama Niladhari',
  issuesGnCertificate: extra.issuesGnCertificate !== false,
  sortOrder: extra.sortOrder || 100,
  ...(extra.fee ? { fee: extra.fee } : {}),
});

const services = [
  service('residence', 'residence_certificate', 'certificate', 'Certificate of Residence', 'පදිංචි සහතිකය', 'குடியிருப்புச் சான்றிதழ்', { sortOrder: 10, fee: 'LKR 250', role: 'GN officer certifies residence; Divisional Secretariat countersignature is needed for attestation.' }),
  service('character', 'character_certificate', 'certificate', 'Character Certificate', 'චරිත සහතිකය', 'நற்பண்புச் சான்றிதழ்', { sortOrder: 20, fee: 'LKR 300', role: 'GN officer provides the character certificate where available.' }),
  service('income', 'income_certificate', 'certificate', 'Income Certificate', 'ආදායම් සහතිකය', 'வருமானச் சான்றிதழ்', { sortOrder: 30, fee: 'LKR 200', role: 'GN officer recommends the application; the Divisional Secretary issues the income certificate.', finalAuthority: 'Divisional Secretariat', issuesGnCertificate: false }),
  service('land', 'land_certificate', 'certificate', 'Land Ownership Confirmation', 'ඉඩම් හිමිකම් තහවුරු කිරීම', 'நில உரிமை உறுதிப்படுத்தல்', { sortOrder: 40, fee: 'LKR 500', role: 'GN officer may assess or recommend land-related information; the Divisional Secretariat handles the final certificate.', finalAuthority: 'Divisional Secretariat', issuesGnCertificate: false }),
  service('family', 'marriage_certificate', 'registration', 'Family Registration', 'පවුල් ලියාපදිංචිය', 'குடும்பப் பதிவு', { sortOrder: 50, fee: 'LKR 400', role: 'GN officer reviews the application; civil registration is handled by the registrar.', finalAuthority: 'Registrar', issuesGnCertificate: false }),
  service('business', 'other', 'permit', 'Business Permit', 'ව්‍යාපාරික අවසර පත්‍රය', 'வணிக அனுமதி', { sortOrder: 60, fee: 'LKR 750', role: 'GN officer reviews supporting information; the permit is issued by the responsible authority.', finalAuthority: 'Responsible authority', issuesGnCertificate: false }),
  service('dependents_certificate', 'dependents_certificate', 'certificate', 'Certificate of Dependents', 'යැපෙන්නන් පිළිබඳ සහතිකය', 'சார்ந்திருப்போர் சான்றிதழ்', { sortOrder: 65, sourceUrl: mfa, role: 'GN officer certifies information about dependents. Divisional Secretariat countersignature is required for attestation.' }),
  service('nic_application_certification', 'nic_application_certification', 'verification', 'NIC Application Certification', 'ජාතික හැඳුනුම්පත් අයදුම්පත සහතික කිරීම', 'தேசிய அடையாள அட்டை விண்ணப்பச் சான்றுறுதி', { sortOrder: 80, sourceUrl: drp, role: 'GN officer certifies the application; the Divisional Secretary countersigns it. The Department for Registration of Persons issues the NIC.', finalAuthority: 'Department for Registration of Persons', issuesGnCertificate: false, checklist: [
    { label: 'Completed NIC application (Form D.R.P/1,7,8)', required: true },
    { label: 'Birth certificate or certified birth registry extract', required: true },
    { label: 'ICAO standard photograph taken within six months', required: true },
    { label: 'Application payment receipt', required: true },
  ] }),
  service('valuation_recommendation', 'valuation_recommendation', 'recommendation', 'Valuation Certificate Recommendation', 'තක්සේරු සහතිකය සඳහා නිර්දේශය', 'மதிப்பீட்டுச் சான்றிதழுக்கான பரிந்துரை', { sortOrder: 90, role: 'GN officer recommends the application to the Divisional Secretary, who issues the valuation certificate.', finalAuthority: 'Divisional Secretariat', issuesGnCertificate: false }),
  service('assessment_recommendation', 'assessment_recommendation', 'recommendation', 'Assessment Report Recommendation', 'තක්සේරු වාර්තාව සඳහා නිර්දේශය', 'மதிப்பீட்டு அறிக்கைக்கான பரிந்துரை', { sortOrder: 100, role: 'GN officer recommends the assessment to the Divisional Secretary, who handles the final certificate.', finalAuthority: 'Divisional Secretariat', issuesGnCertificate: false }),
  service('utilities_recommendation', 'utilities_recommendation', 'recommendation', 'Electricity or Water Connection Recommendation', 'විදුලි හෝ ජල සම්බන්ධතාව සඳහා නිර්දේශය', 'மின்சாரம் அல்லது நீர் இணைப்புக்கான பரிந்துரை', { sortOrder: 110, role: 'GN officer provides a recommendation. The utility provider decides the connection.', finalAuthority: 'Utility provider', issuesGnCertificate: false }),
];

async function seedServiceCatalog() {
  let inserted = 0;
  for (const entry of services) {
    const result = await ServiceCatalog.updateOne({ key: entry.key }, { $setOnInsert: entry }, { upsert: true });
    inserted += result.upsertedCount || 0;
  }
  return { inserted, existing: services.length - inserted, total: await ServiceCatalog.countDocuments({}) };
}

if (require.main === module) {
  mongoose.connect(process.env.MONGO_URI)
    .then(seedServiceCatalog)
    .then(result => console.log(JSON.stringify(result)))
    .catch(error => { console.error(error.message); process.exitCode = 1; })
    .finally(() => mongoose.disconnect());
}

module.exports = { services, seedServiceCatalog };
