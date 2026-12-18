"""
Shared NLP preprocessing pipeline used identically by both ML training
(ml/train.py, ml/cross_platform_eval.py) and the FastAPI backend (backend/main.py).

Supports English, Hinglish (Romanized Hindi), and Hindi (Devanagari script).

Steps executed in exact order by clean(text):
  1. Unicode NFC normalization & lowercase
  2. Convert emojis to words with emoji.demojize (preserve sentiment in emojis)
  3. Remove URLs, "@user" and @mentions, HTML entities, timestamps like "5:14", and '#'
  4. Expand contractions ("n't" -> " not", "can't" -> "can not", "won't" -> "will not", etc.)
  5. Squeeze repeated letters ("soooo" -> "soo") and preserve '?' as 'question_mark'
  6. Remove non-letters while keeping Latin a-z, Devanagari \u0900-\u097F (excluding danda), and underscores
  7. Tokenize with NLTK TweetTokenizer
  8. Remove NLTK English stop words + neutral Hindi/Hinglish postpositions while KEEPING negations
  9. Lemmatize English tokens with WordNetLemmatizer and bind negation bigrams
 10. Return one space-joined string
"""

from pathlib import Path
import re
from typing import Dict, Set
import unicodedata
import emoji
import nltk
from nltk.corpus import stopwords
from nltk.stem import WordNetLemmatizer
from nltk.tokenize import TweetTokenizer

NLTK_DATA_DIR = (Path(__file__).resolve().parent / ".nltk_data").resolve()
if str(NLTK_DATA_DIR) not in nltk.data.path:
    nltk.data.path.insert(0, str(NLTK_DATA_DIR))

KEEP_STOPWORDS: Set[str] = {
    "not",
    "no",
    "nor",
    "never",
    "don",
    "wasn",
    "isn",
    "aren",
    "couldn",
    "didn",
    "doesn",
    "hadn",
    "hasn",
    "haven",
    "shouldn",
    "wouldn",
}

# Pure grammatical postpositions/auxiliaries in Hindi & Hinglish (keep all sentiment & negation words)
HINDI_HINGLISH_STOPWORDS: Set[str] = {
    # Hinglish
    "hai",
    "hain",
    "tha",
    "thi",
    "the",
    "ka",
    "ki",
    "ke",
    "ko",
    "me",
    "mein",
    "se",
    "par",
    "pe",
    "aur",
    "ye",
    "yeh",
    "woh",
    "wo",
    "toh",
    "bhi",
    "hi",
    "ho",
    "hota",
    "hoti",
    "hote",
    "raha",
    "rahi",
    "rahe",
    "kar",
    "karo",
    "kiya",
    "kya",
    "koi",
    "jab",
    "tab",
    "ab",
    # Devanagari Hindi
    "है",
    "हैं",
    "था",
    "थी",
    "थे",
    "का",
    "की",
    "के",
    "को",
    "में",
    "से",
    "पर",
    "और",
    "यह",
    "वह",
    "कि",
    "तो",
    "भी",
    "ही",
    "हो",
    "रहा",
    "रही",
    "रहे",
    "कर",
    "किया",
    "क्या",
    "कोई",
    "एक",
    "इस",
    "उस",
}


def ensure_nltk_resources() -> None:
    """Download required NLTK corpora automatically into a real project directory if missing."""
    NLTK_DATA_DIR.mkdir(parents=True, exist_ok=True)
    resources = [
        (NLTK_DATA_DIR / "corpora" / "stopwords", "stopwords"),
        (NLTK_DATA_DIR / "corpora" / "wordnet.zip", "wordnet"),
        (NLTK_DATA_DIR / "corpora" / "omw-1.4.zip", "omw-1.4"),
    ]
    for expected_path, pkg_name in resources:
        alt_dir = expected_path.with_suffix("")
        if not expected_path.exists() and not alt_dir.exists():
            nltk.download(pkg_name, download_dir=str(NLTK_DATA_DIR), quiet=True)


ensure_nltk_resources()

_TOKENIZER = TweetTokenizer()
_LEMMATIZER = WordNetLemmatizer()
_STOP_WORDS: Set[str] = (
    set(stopwords.words("english")) - KEEP_STOPWORDS
) | HINDI_HINGLISH_STOPWORDS

_EMOJI_TOKEN_RE = re.compile(r"__emoji_(\S+?)__")
_MULTI_UNDERSCORE_RE = re.compile(r"_+")
_APOS_ENTITY_RE = re.compile(r"&(?:#39|#x27|apos);", flags=re.IGNORECASE)
_HTML_ENTITY_RE = re.compile(
    r"&(?:#\d+|#x[0-9a-f]+|[a-z][a-z0-9]*);", flags=re.IGNORECASE
)
_URL_RE = re.compile(r"https?://\S+|www\.\S+")
_MENTION_RE = re.compile(r"@[a-z0-9_]+")
_TIMESTAMP_RE = re.compile(r"\b\d{1,2}:\d{2}(?::\d{2})?\b")
_CANNOT_RE = re.compile(r"\bcan't\b")
_WONOT_RE = re.compile(r"\bwon't\b")
_SHANOT_RE = re.compile(r"\bshan't\b")
_NT_RE = re.compile(r"n't\b")
_RE_CONTRACTION_RE = re.compile(r"'re\b")
_VE_CONTRACTION_RE = re.compile(r"'ve\b")
_LL_CONTRACTION_RE = re.compile(r"'ll\b")
_M_CONTRACTION_RE = re.compile(r"\bi'm\b")
_D_CONTRACTION_RE = re.compile(r"'d\b")
_REPEAT_CHARS_RE = re.compile(r"([a-z])\1{2,}")
_QUESTION_MARK_RE = re.compile(r"\?+")
_EXCLAIM_MARK_RE = re.compile(r"!+")
_RATING_HIGH_RE = re.compile(r"\b(?:10/10|5/5|100%)\b")
_RATING_LOW_RE = re.compile(r"\b(?:0/10|1/10|0/5|1/5|0%)\b")
# Keep Latin a-z, Devanagari \u0900-\u0963 & \u0966-\u097F (strip danda \u0964-\u0965), and '_'
_NON_LETTER_RE = re.compile(r"[^a-z\u0900-\u0963\u0966-\u097f_\s]")
_LONE_UNDERSCORE_RE = re.compile(r"\b_+\b")
_ASCII_WORD_RE = re.compile(r"^[a-z]+$")
_NEGATION_TRIGGERS: Set[str] = {
    "not",
    "no",
    "never",
    "nahi",
    "nhi",
    "mat",
    "नहीं",
    "नही",
    "मत",
}
_NEGATION_BRIDGE_ADVERBS: Set[str] = {
    "very",
    "really",
    "so",
    "too",
    "that",
    "at",
    "bahut",
    "bilkul",
    "बहुत",
    "बिल्कुल",
}
_SLANG_MAP: Dict[str, str] = {
    "idk": "i do not know",
    "tbh": "to be honest",
    "imo": "in my opinion",
    "imho": "in my opinion",
    "omg": "oh my god",
    "smh": "shaking my head",
    "wtf": "what the hell",
    "ngl": "not going to lie",
    "plz": "please",
    "pls": "please",
    "thx": "thank",
    "ty": "thank",
    "luv": "love",
    "gud": "good",
    "wrost": "worst",
    "awsm": "awesome",
    "bht": "bahut",
    "bohot": "bahut",
    "bekaar": "bekar",
    "mst": "mast",
}
_SLANG_RE = re.compile(r"\b(" + "|".join(_SLANG_MAP.keys()) + r")\b")
_HINGLISH_MARKERS: Set[str] = {
    "hai", "hain", "nahi", "nhi", "bahut", "bht", "mast", "bekar", "bakwas",
    "acha", "accha", "badhiya", "bhai", "yaar", "kya", "kaise", "bhi", "toh",
    "aur", "mein", "kar", "karo", "raha", "rahi", "kuch", "mat", "ghatiya",
}
_DEVANAGARI_RE = re.compile(r"[\u0900-\u097f]")
_BENGALI_RE = re.compile(r"[\u0980-\u09ff]")
_ARABIC_RE = re.compile(r"[\u0600-\u06ff]")
_CJK_RE = re.compile(r"[\u4e00-\u9fff]")
_CYRILLIC_RE = re.compile(r"[\u0400-\u04ff]")
_LATIN_RE = re.compile(r"[a-zA-Z]")


def detect_language(text: str) -> str:
    """Detect primary language/script family for routing, diagnostics, and OOD checks."""
    if not isinstance(text, str) or not text.strip():
        return "Unknown"
    n_dev = len(_DEVANAGARI_RE.findall(text))
    n_ben = len(_BENGALI_RE.findall(text))
    n_ara = len(_ARABIC_RE.findall(text))
    n_cjk = len(_CJK_RE.findall(text))
    n_cyr = len(_CYRILLIC_RE.findall(text))
    n_lat = len(_LATIN_RE.findall(text))

    if n_ben >= 2 and n_ben >= max(n_dev, n_lat) * 0.4:
        return "Bengali (Unsupported)"
    if n_ara >= 2 and n_ara >= max(n_dev, n_lat) * 0.4:
        return "Arabic (Unsupported)"
    if n_cjk >= 2 and n_cjk >= max(n_dev, n_lat) * 0.4:
        return "CJK (Unsupported)"
    if n_cyr >= 2 and n_cyr >= max(n_dev, n_lat) * 0.4:
        return "Cyrillic (Unsupported)"

    if n_dev >= 2 and n_lat >= 3:
        return "Mixed (Hindi/English)"
    if n_dev >= 2:
        return "Hindi"
    if n_lat >= 1:
        words = set(re.findall(r"[a-z]+", text.lower()))
        if len(words & _HINGLISH_MARKERS) >= 1:
            return "Hinglish"
        return "English"
    return "Unknown"


def is_supported_language(language: str) -> bool:
    return language in {"English", "Hindi", "Hinglish", "Mixed (Hindi/English)"}


def _normalize_demojized_match(match: re.Match) -> str:
    """Normalize demojized shortcode to lowercase letters and single underscores."""
    raw_name = match.group(1).lower()
    letters_and_underscores = re.sub(r"[^a-z_]", "_", raw_name)
    clean_name = _MULTI_UNDERSCORE_RE.sub("_", letters_and_underscores).strip("_")
    return f" {clean_name} " if clean_name else " "


def clean(text: str) -> str:
    """Clean an English, Hinglish, or Hindi social media comment for sentiment classification."""
    if not isinstance(text, str):
        return ""

    # 1. Unicode NFC normalization & lowercase
    s = unicodedata.normalize("NFC", text).lower()

    # 2. Convert emojis to words with emoji.demojize (preserve sentiment in emojis)
    s = emoji.demojize(s, delimiters=(" __emoji_", "__ "))
    s = _EMOJI_TOKEN_RE.sub(_normalize_demojized_match, s)

    # 3. Remove URLs, "@user" and @mentions, HTML entities, timestamps like "5:14", and '#'
    s = _APOS_ENTITY_RE.sub("'", s)
    s = _HTML_ENTITY_RE.sub(" ", s)
    s = _URL_RE.sub(" ", s)
    s = _MENTION_RE.sub(" ", s)
    s = _TIMESTAMP_RE.sub(" ", s)
    s = s.replace("#", " ")

    # 4. Expand slang & contractions: "can't" -> "can not", "won't" -> "will not", "n't" -> " not"
    s = s.replace("\u2019", "'").replace("\u2018", "'").replace("`", "'")
    s = _RATING_HIGH_RE.sub(" rating_high ", s)
    s = _RATING_LOW_RE.sub(" rating_low ", s)
    s = _SLANG_RE.sub(lambda m: _SLANG_MAP[m.group(1)], s)
    s = _CANNOT_RE.sub("can not", s)
    s = _WONOT_RE.sub("will not", s)
    s = _SHANOT_RE.sub("shall not", s)
    s = _NT_RE.sub(" not", s)
    s = _M_CONTRACTION_RE.sub("i am", s)
    s = _RE_CONTRACTION_RE.sub(" are", s)
    s = _VE_CONTRACTION_RE.sub(" have", s)
    s = _LL_CONTRACTION_RE.sub(" will", s)
    s = _D_CONTRACTION_RE.sub(" would", s)

    # 5. Squeeze repeated Latin letters ("soooo" -> "soo") and preserve '?' / '!'
    s = _REPEAT_CHARS_RE.sub(r"\1\1", s)
    s = _QUESTION_MARK_RE.sub(" question_mark ", s)
    s = _EXCLAIM_MARK_RE.sub(" exclaim_mark ", s)

    # 6. Remove non-letters (keep Latin, Devanagari Hindi, and underscores)
    s = _NON_LETTER_RE.sub(" ", s)
    s = _LONE_UNDERSCORE_RE.sub(" ", s)

    # 7. Tokenize with NLTK TweetTokenizer
    tokens = _TOKENIZER.tokenize(s)

    # 8. Remove English stopwords + neutral Hindi/Hinglish fillers while keeping negations
    # 9. Lemmatize English words with WordNetLemmatizer and bind negation bigrams
    filtered_lemmas = []
    for tok in tokens:
        tok_stripped = tok.strip("_")
        if not tok_stripped or tok_stripped in _STOP_WORDS:
            continue
        if _ASCII_WORD_RE.match(tok_stripped):
            lemma = _LEMMATIZER.lemmatize(tok_stripped)
        else:
            lemma = tok_stripped
        if lemma and lemma not in _STOP_WORDS:
            filtered_lemmas.append(lemma)

    cleaned_tokens = []
    idx = 0
    n_tokens = len(filtered_lemmas)
    while idx < n_tokens:
        cur = filtered_lemmas[idx]
        if (
            cur in _NEGATION_TRIGGERS
            and idx + 1 < n_tokens
            and filtered_lemmas[idx + 1] not in {"question_mark", "exclaim_mark"}
            and filtered_lemmas[idx + 1] not in _NEGATION_TRIGGERS
        ):
            nxt = filtered_lemmas[idx + 1]
            cleaned_tokens.append(f"{cur}_{nxt}")
            if (
                nxt in _NEGATION_BRIDGE_ADVERBS
                and idx + 2 < n_tokens
                and filtered_lemmas[idx + 2] not in {"question_mark", "exclaim_mark"}
                and filtered_lemmas[idx + 2] not in _NEGATION_TRIGGERS
            ):
                cleaned_tokens.append(f"{cur}_{filtered_lemmas[idx + 2]}")
                idx += 3
            else:
                idx += 2
        else:
            cleaned_tokens.append(cur)
            idx += 1

    # Drop standalone punctuation tokens if there are no other content tokens
    if cleaned_tokens and all(t in {"question_mark", "exclaim_mark"} for t in cleaned_tokens):
        return ""

    # 10. Return one joined string
    return " ".join(cleaned_tokens)
