import ScrollStack, { ScrollStackItem } from "../components/ScrollStack";
import {
  FastApiLogo,
  HuggingFaceLogo,
  PlatformLogo,
  PythonLogo,
  ReactLogo,
  TensorFlowLogo,
} from "../components/PlatformLogo";

const TECH_STACK = [
  {
    name: "Hugging Face Datasets",
    role: "YouTube + TweetEval ingestion",
    icon: <HuggingFaceLogo className="w-6 h-6 shrink-0" />,
  },
  {
    name: "Python + NLTK",
    role: "TweetTokenizer, stopwords, WordNet",
    icon: <PythonLogo className="w-6 h-6 shrink-0" />,
  },
  {
    name: "TensorFlow / Keras",
    role: "Masked Embedding + 64-unit LSTM",
    icon: <TensorFlowLogo className="w-6 h-6 shrink-0" />,
  },
  {
    name: "FastAPI + Uvicorn",
    role: "Single-load inference & batch CSV",
    icon: <FastApiLogo className="w-6 h-6 shrink-0" />,
  },
  {
    name: "React + Vite + Tailwind",
    role: "Responsive analytics dashboard",
    icon: <ReactLogo className="w-6 h-6 shrink-0" />,
  },
];

const PIPELINE_STEPS = [
  {
    step: "01",
    title: "Multi-Source Standardization & Deduplication",
    code: "ml/download_data.py → ml/data_loader.py",
    platforms: ["YouTube", "Twitter", "Facebook", "Instagram", "Reddit"],
    summary:
      "Combines comments from YouTube, Twitter, and custom CSVs into one balanced dataset.",
    highlights: [
      "Unified 3-class labels: Negative (0), Neutral (1), Positive (2)",
      "Exact duplicate texts removed across every platform",
      "Stratified 20,000-row cap per source prevents platform bias",
    ],
  },
  {
    step: "02",
    title: "Emoji Demojization & Noise Stripping",
    code: "ml/preprocess.py :: clean()",
    summary:
      "Preserves emotional emoji signals while stripping social media clutter.",
    highlights: [
      "Converts emojis into descriptive tokens (e.g. smiling_face_with_heart_eyes)",
      "Removes URLs, @mentions, HTML entities, and video timestamps like 5:14",
      "Lowercases text and strips '#' symbols while keeping hashtag words",
    ],
  },
  {
    step: "03",
    title: "Contraction Expansion & Negation-Safe Filtering",
    code: "TweetTokenizer + stopwords + WordNetLemmatizer",
    summary:
      "Normalizes slang and repeated letters without losing critical negation words.",
    highlights: [
      "Expands contractions (\"can't\" → \"can not\") & squeezes repeats (\"soooo\" → \"soo\")",
      "Retains negation cues (not, no, never, didn, wasn) during stopword removal",
      "Lemmatizes tokens with WordNet for cleaner vocabulary coverage",
    ],
  },
  {
    step: "04",
    title: "Train-Only Vocabulary & Sequence Padding",
    code: "Keras Tokenizer(num_words=20000, oov_token='<OOV>')",
    summary:
      "Builds a leak-free 20k-word vocabulary and standardizes sequence length.",
    highlights: [
      "Stratified 80/20 train-test and 90/10 train-validation splits",
      "Tokenizer fits strictly on training text to prevent data leakage",
      "Dynamic MAXLEN set at the 95th percentile with post-padding & truncation",
    ],
  },
  {
    step: "05",
    title: "Class-Weighted TensorFlow LSTM",
    code: "Embedding(20000, 128) → LSTM(64) → Dense(64) → Softmax(3)",
    summary:
      "Learns word order and context with balanced class weighting.",
    highlights: [
      "Zero-masked Embedding layer feeds a 64-unit LSTM (dropout 0.3)",
      "Trained with balanced class weights, Adam, EarlyStopping & LR scheduling",
      "Platform identity is never passed as a feature to the model",
    ],
  },
  {
    step: "06",
    title: "Single-Source Production Inference",
    code: "backend/main.py → clean() from ml/preprocess.py",
    summary:
      "Runs the exact same preprocessing code in production as during training.",
    highlights: [
      "Loads model, tokenizer, MAXLEN, and metrics once at FastAPI startup",
      "Imports clean() directly from ml/preprocess.py — zero training-serving skew",
      "Powers both real-time single checks and 500-row batch CSV scoring",
    ],
  },
];

const LIMITATIONS = [
  {
    title: "Cross-Dataset Label Drift",
    description:
      "Annotators across TweetEval, YouTube, Hindi, and Hinglish corpora apply different thresholds for mild praise, rhetorical questions, and factual statements—creating inconsistent Neutral vs. Positive/Negative boundaries.",
  },
  {
    title: "Neutral Is the Hardest Boundary Class",
    description:
      "Neutral comments sit between Positive and Negative and often share vocabulary with both—such as support questions, hedged opinions, or mixed reviews with one compliment and one complaint.",
  },
  {
    title: "Blind to Sarcasm & Thread Context",
    description:
      'Sarcastic posts ("Oh brilliant, another crash right before my deadline") use overtly positive phrasing without world knowledge or conversation context, causing both the Bi-LSTM and TF-IDF baseline to predict Positive.',
  },
  {
    title: "Scoped to English, Hindi & Hinglish",
    description:
      "Preprocessing supports Latin (English/Hinglish) and Devanagari (Hindi) scripts, while WordNet lemmatization applies only to English. Comments in other languages or scripts are stripped or mapped to <OOV>.",
  },
  {
    title: "Platform Slang Drifts Over Time",
    description:
      "Online slang, memes, and cultural references evolve faster than static training datasets. Newly coined expressions and shifting idioms degrade accuracy without periodic retraining.",
  },
  {
    title: "High Variance on Small Platform Slices",
    description:
      "Custom platform CSVs added to ml/data/extra/ with fewer than 500 rows yield small held-out test splits, resulting in noisy, high-variance per-platform evaluation metrics.",
  },
  {
    title: "Fixed 25,000-Token Word Vocabulary",
    description:
      "Tokenization caps the vocabulary at the top 25,000 training tokens (including negation bigrams). Rare words, creative misspellings, and niche jargon map to <OOV>, unlike subword Transformer tokenizers.",
  },
];

export default function HowItWorksPage() {
  return (
    <div className="space-y-6 sm:space-y-8 lg:space-y-10">
      {/* Floating Rounded Glassmorphic Hero */}
      <section className="glass-hero p-6 sm:p-8 lg:p-10">
        <div className="relative z-10 space-y-3.5 sm:space-y-4">
          <span className="glass-pill inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-mono uppercase tracking-[0.08em] text-[#CBD5E1]">
            <span className="w-2 h-2 rounded-full bg-[#E00000] ring-2 ring-[#9FED72]" />
            Architecture &amp; Methodology
          </span>
          <h1 className="text-3xl sm:text-5xl lg:text-[52px] text-[#F1F5F9]">
            How the Pipeline Works
          </h1>
          <p className="text-sm sm:text-base text-[#CBD5E1] max-w-2xl leading-relaxed">
            From multi-platform raw social comments to NLTK normalization and
            TensorFlow LSTM sequence classification, with zero duplication
            between offline training and live API inference.
          </p>
        </div>
      </section>

      {/* Official Stack Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
        {TECH_STACK.map((tech) => (
          <div
            key={tech.name}
            className="editorial-card p-3.5 sm:p-4 flex items-center gap-3"
          >
            {tech.icon}
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#F1F5F9] truncate">
                {tech.name}
              </p>
              <p className="text-[11px] text-[#94A3B8] truncate">{tech.role}</p>
            </div>
          </div>
        ))}
      </section>

      {/* Pipeline Steps */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
          <h2 className="font-bold tracking-tight text-2xl sm:text-3xl text-[#F1F5F9]">
            End-to-End Processing Pipeline
          </h2>
          <span className="text-xs font-mono text-[#94A3B8]">
            Scroll inside stack to inspect all {PIPELINE_STEPS.length} stages
          </span>
        </div>

        <div className="h-[540px] sm:h-[520px] rounded-3xl border border-white/15 bg-[#0B0F17]/80 overflow-hidden">
          <ScrollStack
            itemDistance={56}
            itemStackDistance={14}
            stackPosition="6%"
            itemScale={0.035}
            baseScale={0.86}
            dimAmount={0.18}
            holdDistance={100}
            smoothScroll={true}
            snap={true}
          >
            {PIPELINE_STEPS.map((item, idx) => (
              <ScrollStackItem
                key={item.step}
                itemClassName="!h-auto min-h-[16rem] sm:min-h-[17rem] !p-4 sm:!p-7 lg:!p-8 !bg-[#141A26] !text-[#F1F5F9] border border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_18px_40px_-18px_rgba(0,0,0,0.85)]"
              >
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-center">
                  <div className="lg:col-span-5 space-y-3">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="px-3 py-1 rounded-full bg-[#F59E0B]/15 border border-[#F59E0B]/40 font-mono text-xs font-semibold text-[#FBBF24] shrink-0">
                        Step {item.step}
                      </span>
                      <span className="text-xs font-mono text-[#64748B]">
                        0{idx + 1} / 0{PIPELINE_STEPS.length}
                      </span>
                    </div>

                    <h3 className="font-bold tracking-tight text-xl sm:text-2xl text-white">
                      {item.title}
                    </h3>
                    <p className="text-sm sm:text-base text-[#CBD5E1] leading-relaxed">
                      {item.summary}
                    </p>

                    <div className="pt-1 flex flex-wrap items-center gap-3">
                      <code className="font-mono text-[11px] sm:text-xs text-[#A3B3C6] bg-white/[0.04] border border-white/10 px-2.5 py-1 rounded-lg truncate max-w-full">
                        {item.code}
                      </code>
                      {item.platforms && (
                        <div className="flex items-center gap-2">
                          {item.platforms.map((p) => (
                            <PlatformLogo
                              key={p}
                              platform={p}
                              className="w-5 h-5"
                              idSuffix={`pipe-${p}`}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="lg:col-span-7 rounded-2xl bg-[#0B0F17]/80 border border-white/10 p-4 sm:p-5">
                    <p className="text-[11px] font-mono uppercase tracking-[0.08em] text-[#64748B] mb-3">
                      Stage Details
                    </p>
                    <ul className="space-y-2.5">
                      {item.highlights.map((point) => (
                        <li
                          key={point}
                          className="flex items-start gap-2.5 text-xs sm:text-sm text-[#E2E8F0] leading-relaxed"
                        >
                          <span
                            className="mt-2 w-1.5 h-1.5 rounded-full bg-[#4ADE80] shrink-0"
                            aria-hidden="true"
                          />
                          <span>{point}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </ScrollStackItem>
            ))}
          </ScrollStack>
        </div>
      </section>

      {/* Limitations */}
      <section className="space-y-4">
        <div className="space-y-1">
          <h2 className="font-bold tracking-tight text-2xl sm:text-3xl text-[#F1F5F9]">
            Known Limitations &amp; Failure Modes
          </h2>
          <p className="text-xs sm:text-sm text-[#94A3B8]">
            Documented constraints of word-level Bi-LSTM sentiment
            classification on real-world social media text.
          </p>
        </div>

        <div className="editorial-card divide-y divide-[#FFA97B]/35">
          {LIMITATIONS.map((lim, idx) => (
            <div
              key={lim.title}
              className="p-4 sm:p-6 flex flex-col md:flex-row md:items-baseline gap-2 md:gap-6"
            >
              <div className="md:w-64 lg:w-72 shrink-0 flex items-baseline gap-2.5">
                <span className="font-mono text-xs font-semibold text-[#E00000]">
                  0{idx + 1}.
                </span>
                <h3 className="font-semibold text-sm text-[#F1F5F9]">
                  {lim.title}
                </h3>
              </div>
              <p className="text-xs sm:text-sm text-[#CBD5E1] leading-relaxed">
                {lim.description}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
