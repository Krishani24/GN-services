import re

NIC_OLD_RE = re.compile(r"\b\d{9}[vVxX]\b")
NIC_NEW_RE = re.compile(r"\b\d{12}\b")

NIC_KEYWORDS = ["SRI LANKA", "IDENTITY CARD", "NATIONAL IDENTITY"]
BIRTH_CERT_KEYWORDS = ["BIRTH CERTIFICATE", "REGISTRAR GENERAL"]

# v1 scope: only NIC and Birth Certificate are classified; every other
# checklist label (bank statements, deeds, etc.) must fall through to "unknown".
SUPPORTED_TYPES = {"nic", "birth_certificate"}


def classify_document(text: str):
    """
    Heuristic classification from keyword presence and the NIC-number regex.
    Returns (detected_type, confidence). Confidence is a rough heuristic
    score for UI display, not a calibrated probability.
    """
    upper = text.upper()

    nic_keyword_hits = sum(1 for kw in NIC_KEYWORDS if kw in upper)
    birth_keyword_hits = sum(1 for kw in BIRTH_CERT_KEYWORDS if kw in upper)
    has_nic_number = bool(NIC_OLD_RE.search(text) or NIC_NEW_RE.search(text))

    nic_score = nic_keyword_hits * 0.3 + (0.4 if has_nic_number else 0)
    birth_score = birth_keyword_hits * 0.45

    if nic_score == 0 and birth_score == 0:
        return "unknown", 0.0

    if nic_score >= birth_score:
        return "nic", min(nic_score, 1.0)
    return "birth_certificate", min(birth_score, 1.0)
