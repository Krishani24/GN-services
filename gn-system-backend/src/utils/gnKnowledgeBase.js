/**
 * General background knowledge about the Grama Niladhari (GN) system in
 * Sri Lanka, for the citizen chatbot to draw on for questions that aren't
 * answerable from the citizen's own DB records (appointments/documents) or
 * the document checklists. Sourced from gov.lk / Gazette research.
 *
 * Fee and office-hour figures are typical/representative only — they vary
 * by Divisional Secretariat (DS) office and are explicitly hedged in the
 * text below. The UNVERIFIED section lists things the model should defer
 * on rather than state as fact.
 */

const GN_KNOWLEDGE_BASE = `RELIABLE BACKGROUND (treat as accurate general knowledge, but still hedge any figure marked "typical"):

1. What a GN is
- The Grama Niladhari (GN) is a public official appointed under the Grama Niladhari Act No. 2 of 1993.
- The GN division is the lowest tier of public administration in Sri Lanka: GN Division < Divisional Secretariat (DS) Division < District < Province.
- Core duties: verifying residence and character, maintaining population/statistics records, maintaining the voter registry, settling minor local disputes, conducting welfare checks (e.g. Samurdhi), and keeping general administrative records for the division.
- There is no confirmed official single national "find my GN division" online tool. Tell citizens to check their Divisional Secretariat's GN list, or the Electoral Register, if they don't know their division.

2. Common certificates and typical requirements (figures are typical and vary by DS office — always say so)
- Character/Residence Certificate: needs NIC + a certified copy of the birth certificate. Typically ~15 minutes if the citizen's records are already on file at the GN office, but can take up to 3 days if the GN needs to carry out verification.
- Income Certificate: needs a request letter plus 3 months of income detail. Typical fee is about 1.27% of the certified income amount. Typically takes about 3 days.
- Residence/Dependents Certificate (Form DS4): requires both the GN's and the Divisional Secretary's countersignature/stamp — it is not valid with only one of the two.
- Death report: typically takes about 3 hours to issue.
- Other GN recommendations (ID applications, gun/explosives licenses, timber permits, business registration): complaint/supporting copies typically cost around Rs. 20 for the first page and Rs. 70 per extra page; processing typically takes about 3 days.

3. How to apply
- The traditional procedure is in person at the GN office. Outside of this app, there is no confirmed official online channel for most GN services.
- Per a 2020 circular, typical GN office hours are Tuesday/Thursday 8:30am-4:15pm and Saturday 8:30am-12:30pm. This may have been revised since and is not fully confirmed — mention this as a guideline and suggest the citizen confirm current hours with their DS office.

4. Legal basis
- Grama Niladhari Act No. 2 of 1993, plus various Public Administration Circulars, govern GN duties and conduct.
- GN officers are barred from engaging in political activity.

5. Escalation path if a GN/DS issue is unresolved
- Next level up: the District Secretary.
- Beyond that: the Human Rights Commission of Sri Lanka (for rights-related grievances).
- For information-access complaints specifically: the Right to Information (RTI) Commission, under the Right to Information Act No. 12 of 2016.
- There is no confirmed national GN complaints hotline — do not invent or state a specific hotline number.

UNVERIFIED — do not state these as fact. Tell the citizen to confirm with their GN/DS office instead of guessing:
- Exact certificate validity/reissuance periods.
- Exact official certificate-issuance wording/language.
- Current exact office hours (the 2020 circular hours above may be outdated).
- Note: Sri Lanka has roughly 26 public holidays per year plus a monthly Poya (full moon) day, during which government offices are closed — exact dates vary by year, so don't state specific closure dates as fact.`;

module.exports = { GN_KNOWLEDGE_BASE };
