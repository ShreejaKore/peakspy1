// Recommendation rules combining learner goals and baseline diagnostic performance
function generateSubjectRecommendations({ goalsAndInterests = {}, assessmentScores = {} }) {
  // Available subjects: LITERACY (English communication / letters), NUMERACY (Basic maths & money), DIGITAL (Smartphone & digital awareness)
  const recommendations = [];

  // 1. Communicating in English / Literacy Track
  const wantsEnglish = goalsAndInterests.wantEnglish || goalsAndInterests.communicateConfidently || false;
  const englishScore = typeof assessmentScores.LITERACY === 'number' ? assessmentScores.LITERACY : null;
  const englishNeedsWork = englishScore !== null && englishScore < 3;

  if (wantsEnglish || englishNeedsWork) {
    recommendations.push({
      subjectCode: 'LITERACY',
      title: 'Communicating in English & Reading',
      reason: wantsEnglish
        ? 'Based on your interest in communicating more confidently and reading signage'
        : 'Recommended to build foundation in recognizing letters, everyday words and sentences',
      suggestedLevel: englishScore !== null && englishScore >= 2 ? 'LEVEL_2' : 'LEVEL_1'
    });
  }

  // 2. Basic Maths / Numeracy Track
  const wantsMath = goalsAndInterests.handleMoney || goalsAndInterests.calculateExpenses || false;
  const mathScore = typeof assessmentScores.NUMERACY === 'number' ? assessmentScores.NUMERACY : null;
  const mathNeedsWork = mathScore !== null && mathScore < 3;

  if (wantsMath || mathNeedsWork) {
    recommendations.push({
      subjectCode: 'NUMERACY',
      title: 'Basic Maths & Everyday Money',
      reason: wantsMath
        ? 'Based on your interest in managing market expenses and calculating currency'
        : 'Recommended to strengthen practical arithmetic, notes counting and market change',
      suggestedLevel: mathScore !== null && mathScore >= 2 ? 'LEVEL_2' : 'LEVEL_1'
    });
  }

  // 3. Digital Literacy Track
  const wantsPhone = goalsAndInterests.usePhone || goalsAndInterests.smartphoneIndependence || false;
  const digitalScore = typeof assessmentScores.DIGITAL === 'number' ? assessmentScores.DIGITAL : null;
  const digitalNeedsWork = digitalScore !== null && digitalScore < 3;

  if (wantsPhone || digitalNeedsWork) {
    recommendations.push({
      subjectCode: 'DIGITAL',
      title: 'Digital Literacy & Smartphone Safety',
      reason: wantsPhone
        ? 'Based on your goal to use your smartphone independently and safely'
        : 'Recommended to become confident with apps, soundbox audio alerts and safe UPI',
      suggestedLevel: digitalScore !== null && digitalScore >= 2 ? 'LEVEL_2' : 'LEVEL_1'
    });
  }

  // Fallback: If no specific triggers, suggest Literacy and Numeracy as practical defaults
  if (recommendations.length === 0) {
    recommendations.push(
      {
        subjectCode: 'LITERACY',
        title: 'Communicating in English & Reading',
        reason: 'Builds foundational reading and daily vocabulary',
        suggestedLevel: 'LEVEL_1'
      },
      {
        subjectCode: 'NUMERACY',
        title: 'Basic Maths & Everyday Money',
        reason: 'Helps in daily calculations and currency verification',
        suggestedLevel: 'LEVEL_1'
      }
    );
  }

  return recommendations;
}

module.exports = {
  generateSubjectRecommendations
};
