export function computeScoreboard(balls, innings = 1) {
  const innBalls = balls.filter((b) => b.innings === innings);
  const runs = innBalls.reduce((sum, b) => sum + b.runs + b.extras, 0);
  const wickets = innBalls.filter((b) => b.is_wicket).length;
  const legalBalls = innBalls.filter((b) => b.is_legal).length;

  const completedOvers = Math.floor(legalBalls / 6);
  const remainingBalls = legalBalls % 6;
  const oversDisplay = `${completedOvers}.${remainingBalls}`;
  const runRate = legalBalls > 0 ? ((runs / legalBalls) * 6).toFixed(2) : '0.00';

  return {
    innings,
    runs,
    wickets,
    legalBalls,
    overs: oversDisplay,
    runRate,
  };
}

export function getBucketForRuns(runs) {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

export function scorePrediction(predictedBucket, actualRuns) {
  const order = ['0-5', '6-10', '11+'];
  const actualBucket = getBucketForRuns(actualRuns);
  const diff = Math.abs(order.indexOf(predictedBucket) - order.indexOf(actualBucket));
  if (diff === 0) return 10;
  if (diff === 1) return 3;
  return 0;
}