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
    code: "ml/download_data.py -> ml/data_loader.py",
    platforms: ["YouTube", "Twitter", "Facebook", "Instagram", "Reddit"],
    detail:
      "Comments from YouTube (aicabzlo/youtube_comments_sentiment_analysis), Twitter (cardiffnlp/tweet_eval sentiment), and any user CSVs in ml/data/extra/ are mapped to Negative (0), Neutral (1), and Positive (2). Exact duplicate texts are dropped across all sources and each platform is stratified-capped at 20,000 rows so no single source dominates.",
  },
  {
    step: "02",
    title: "Emoji Demojization & Noise Stripping",
    code: "ml/preprocess.py :: clean()",
    detail:
      "Text is lowercased and Unicode emojis are converted into underscore tokens via emoji.demojize (e.g., smiling_face_with_heart_eyes) because emojis carry strong sentiment signal. URLs, @mentions, HTML entities, video timestamps like 5:14, and '#' markers are stripped.",
  },
  {
    step: "03",
    title: "Contraction Expansion, Letter Squeezing & Negation-Safe NLTK Filtering",
    code: "TweetTokenizer + stopwords + WordNetLemmatizer",
    detail:
      'Contractions expand ("can\'t" -> "can not", "won\'t" -> "will not", "n\'t" -> " not") and elongated characters squeeze ("soooo" -> "soo"). NLTK TweetTokenizer segments tokens, NLTK English stop words are removed while explicitly retaining negation cues (not, no, nor, never, don, wasn, isn, couldn, didn, etc.), and WordNetLemmatizer normalizes word forms.',
  },
  {
    step: "04",
    title: "Train-Only Vocabulary & Dynamic Sequence Padding",
    code: "Keras Tokenizer(num_words=20000, oov_token='<OOV>')",
    detail:
      "Data splits 80/20 into train/test and 90/10 into train/validation stratified on platform + label. The Keras Tokenizer fits strictly on the training split to prevent data leakage, and MAXLEN is set to the 95th percentile of training token lengths (clipped to 20..100) using post-padding and post-truncation.",
  },
  {
    step: "05",
    title: "Class-Weighted TensorFlow LSTM Architecture",
    code: "Embedding(20000, 128, mask_zero=True) -> LSTM(64) -> Dense(64) -> Dense(3)",
    detail:
      "An Embedding layer with zero-masking feeds a 64-unit LSTM (dropout=0.3), followed by Dense(64, relu), Dropout(0.4), and a 3-unit Softmax head trained with balanced class weights, Adam (lr=1e-3), EarlyStopping, and ReduceLROnPlateau. Platform identity is never passed to the model.",
  },
  {
    step: "06",
    title: "Shared Single-Source Preprocessing in Production",
    code: "backend/main.py imports clean() from ml/preprocess.py",
    detail:
      "At startup, FastAPI loads sentiment_lstm.keras, tokenizer.pkl, MAXLEN, and metrics.json once into memory and imports the exact same clean() function from ml/preprocess.py, eliminating training-serving skew.",
  },
];

const LIMITATIONS = [
  {
    title: "Label Definitions Differ Across Datasets",
    description:
      "Crowdsourced annotators on Twitter (TweetEval) and YouTube apply different thresholds when deciding whether mild praise, rhetorical questions, or factual news headlines count as Neutral versus Negative/Positive.",
  },
  {
    title: "Neutral Is the Hardest Boundary Class",
    description:
      "Neutral comments sit between Positive and Negative and frequently share vocabulary with both (e.g., troubleshooting questions or mixed reviews containing one compliment and one complaint).",
  },
  {
    title: "Sarcasm and Irony Are Not Handled",
    description:
      'Sarcastic posts ("Oh brilliant, another crash right before my deadline") use overtly positive words without world knowledge or thread context, causing lexical and sequence classifiers to misclassify them as Positive.',
  },
  {
    title: "English-Only NLP Pipeline",
    description:
      "NLTK English stop words and WordNet lemmatization assume English text. Non-English or code-switched comments lose most tokens or map entirely to <OOV>.",
  },
  {
    title: "Platform Slang Drifts Over Time",
    description:
      "Social media slang, memes, and cultural references evolve rapidly. Static historical datasets cannot capture newly coined expressions without periodic retraining.",
  },
  {
    title: "Small Platforms Yield Unreliable Per-Platform Scores",
    description:
      "If a custom platform CSV added to ml/data/extra/ has fewer than 500 rows, its held-out test slice has high statistical variance and cannot be evaluated reliably.",
  },
  {
    title: "Fixed 20,000-Word Unigram Vocabulary",
    description:
      "Word-level tokenization caps vocabulary at the top 20,000 training words and maps rare words, misspellings, or domain jargon to <OOV>, unlike subword Transformer tokenizers.",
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

        <div className="h-[440px] sm:h-[480px] rounded-3xl border border-white/10 bg-[#0B0F17]/75 overflow-hidden">
          <ScrollStack
            itemDistance={64}
            itemStackDistance={20}
            stackPosition="10%"
            itemScale={0.04}
            baseScale={0.84}
            dimAmount={0.22}
            holdDistance={120}
            smoothScroll={true}
            snap={true}
          >
            {PIPELINE_STEPS.map((item) => (
              <ScrollStackItem
                key={item.step}
                itemClassName="!h-auto min-h-[15rem] sm:min-h-[16.5rem] !p-5 sm:!p-7 !bg-[#121722] !text-[#F1F5F9] border border-white/10 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-[#F59E0B]/20 border border-[#FFA97B]/80 font-mono text-xs font-semibold text-[#FBBF24] shrink-0">
                      Step {item.step}
                    </span>
                    <span className="font-mono text-[11px] text-[#94A3B8] truncate max-w-full">
                      {item.code}
                    </span>
                  </div>
                  <h3 className="font-semibold text-base sm:text-lg text-[#F1F5F9]">
                    {item.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#CBD5E1] leading-relaxed">
                    {item.detail}
                  </p>
                </div>

                {item.platforms && (
                  <div className="pt-2.5 flex flex-wrap items-center gap-2 border-t border-slate-700/60">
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
            Documented constraints of word-level LSTM sentiment classification
            on social media text.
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
