// Matches spoken voice transcripts to option IDs ('A', 'B', 'C', 'D') across 6 languages

const ORDINAL_MAP = {
  A: ['a', 'option a', 'first', 'one', '1', 'ಮೊದಲ', 'ಒಂದು', 'पहला', 'एक', 'முதல்', 'ஒன்று', 'మొదటి', 'ఒకటి', 'पहिला'],
  B: ['b', 'option b', 'second', 'two', '2', 'ಎರಡನೇ', 'ಎರಡು', 'दूसरा', 'दो', 'இரண்டாவது', 'இரண்டு', 'రెండవ', 'రెండు', 'दुसरा'],
  C: ['c', 'option c', 'third', 'three', '3', 'ಮೂರನೇ', 'ಮೂರು', 'तीसरा', 'तीन', 'மூன்றாவது', 'மூன்று', 'మూడవ', 'మూడు', 'तिसरा'],
  D: ['d', 'option d', 'fourth', 'four', '4', 'ನಾಲ್ಕನೇ', 'ನಾಲ್ಕು', 'चौथा', 'चार', 'நான்காவது', 'நான்கு', 'నాల్గవ', 'నాలుగు', 'चौथा'],
};

export function matchSpokenOption(transcript, optionsObj) {
  if (!transcript || !optionsObj) return null;
  const norm = transcript.trim().toLowerCase();

  // 1. Check option letter or ordinal keyword
  for (const [optId, keywords] of Object.entries(ORDINAL_MAP)) {
    if (optionsObj[optId] && keywords.some((kw) => norm === kw || norm.includes(kw))) {
      return optId;
    }
  }

  // 2. Fuzzy word overlap against option text
  let bestId = null;
  let bestScore = 0;
  for (const [optId, meta] of Object.entries(optionsObj)) {
    const words = (meta?.text || '').toLowerCase().split(/\s+/).filter((w) => w.length > 2);
    const hits = words.filter((w) => norm.includes(w)).length;
    if (hits > bestScore) {
      bestScore = hits;
      bestId = optId;
    }
  }
  return bestScore > 0 ? bestId : null;
}
