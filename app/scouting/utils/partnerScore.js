export function calculatePartnerScore(myTeam, partner, gameMode) {
  return getPartnerScoreBreakdown(myTeam, partner, gameMode).score;
}

export function getPartnerScoreBreakdown(myTeam, partner, gameMode) {
  if (!myTeam || !partner) {
    return { items: [], rawTotal: 0, score: 0, capped: false };
  }

  const isOverride = gameMode === "override" || partner.gameMode === "override";
  const autonConsistency = partner.hasAuton === "yes" ? (Number(partner.autonConsistency) || 0) : 0;
  const autonPoints = partner.hasAuton === "yes" ? (Number(partner.autonPoints) || 0) : 0;
  const autonScore = partner.hasAuton === "yes"
    ? (autonConsistency / 100) * (15 + Math.min(autonPoints, 20))
    : 0;

  const strategySynergy = myTeam.primaryStrategy === "offense" &&
    (partner.primaryStrategy === "defense" || partner.primaryStrategy === "balanced") ? 15 : 0;
  const autonGapFill = myTeam.hasAuton !== "yes" && partner.hasAuton === "yes"
    ? (autonConsistency / 100) * 15
    : 0;
  const items = [{
    label: "Auton performance",
    points: autonScore,
    max: 35,
    formula: partner.hasAuton === "yes"
      ? `${autonConsistency}% consistency × (15 + min(${autonPoints}, 20) auton points) ÷ 100`
      : "No auton",
  }];

  const speedPoints = (speed, scores) => scores[speed] ?? 0;
  const speedFormula = (speed, scores) =>
    `${speed || "unset"} = ${speedPoints(speed, scores)} pts (fast ${scores.fast}, average ${scores.average}, slow ${scores.slow})`;
  if (isOverride) {
    const blockScores = { fast: 10, average: 5, slow: 2.5 };
    const cupScores = { fast: 10, average: 5, slow: 2.5 };
    const flippingScore = (partner.canFlipBlocks === "yes" ? 5 : 0) +
      (partner.canFlipCups === "yes" ? 5 : 0);
    const mobilityScore = speedPoints(partner.drivetrainSpeed, { fast: 10, average: 6, slow: 3 });
    items.push(
      { label: "Block scoring speed", points: speedPoints(partner.blockScoringSpeed, blockScores), max: 10, formula: speedFormula(partner.blockScoringSpeed, blockScores) },
      { label: "Cup scoring speed", points: speedPoints(partner.cupScoringSpeed, cupScores), max: 10, formula: speedFormula(partner.cupScoringSpeed, cupScores) },
      { label: "Flipping capabilities", points: flippingScore, max: 10, formula: `${partner.canFlipBlocks === "yes" ? "5 block" : "0 block"} + ${partner.canFlipCups === "yes" ? "5 cup" : "0 cup"} flip points` },
      { label: "Toggle ability", points: partner.hasToggleAbility === "yes" ? 10 : 0, max: 10, formula: partner.hasToggleAbility === "yes" ? "Toggle available" : "No toggle" },
      { label: "Drivetrain speed", points: mobilityScore, max: 10, formula: speedFormula(partner.drivetrainSpeed, { fast: 10, average: 6, slow: 3 }) },
      { label: "Strategy synergy", points: strategySynergy, max: 15, formula: strategySynergy ? "Your offense + partner defense/balanced" : "No qualifying strategy pairing" },
      { label: "Auton gap-fill", points: autonGapFill, max: 15, formula: autonGapFill ? `${autonConsistency}% consistency × 15 ÷ 100` : "Only awarded when your team has no auton" },
    );
  } else {
    let matchloaderScore = 0;
    if (partner.hasMatchloaderIntake === "yes") {
      matchloaderScore = speedPoints(partner.matchloaderSpeed, { fast: 10, med: 7, slow: 4 }) || 5;
    }
    const parkingScore = (partner.singleParking === "yes" ? 5 : 0) +
      (partner.doubleParking === "yes" ? 5 : 0);
    items.push(
      { label: "Drivetrain speed", points: speedPoints(partner.drivetrainSpeed, { fast: 10, average: 5, slow: 2.5 }), max: 10, formula: speedFormula(partner.drivetrainSpeed, { fast: 10, average: 5, slow: 2.5 }) },
      { label: "Matchloader intake", points: matchloaderScore, max: 10, formula: partner.hasMatchloaderIntake === "yes" ? `${partner.matchloaderSpeed || "default"} speed = ${matchloaderScore} pts (fast 10, med 7, slow 4, default 5)` : "No matchloader intake" },
      { label: "De-scoring", points: partner.deScoring === "yes" ? 10 : 0, max: 10, formula: partner.deScoring === "yes" ? "De-scoring available" : "No de-scoring" },
      { label: "End-game parking", points: parkingScore, max: 10, formula: `${partner.singleParking === "yes" ? "5 single" : "0 single"} + ${partner.doubleParking === "yes" ? "5 double" : "0 double"} parking points` },
      { label: "Scoring speed", points: speedPoints(partner.scoringSpeed, { fast: 10, average: 5, slow: 2.5 }), max: 10, formula: speedFormula(partner.scoringSpeed, { fast: 10, average: 5, slow: 2.5 }) },
      { label: "Strategy synergy", points: strategySynergy, max: 15, formula: strategySynergy ? "Your offense + partner defense/balanced" : "No qualifying strategy pairing" },
      { label: "Auton gap-fill", points: autonGapFill, max: 15, formula: autonGapFill ? `${autonConsistency}% consistency × 15 ÷ 100` : "Only awarded when your team has no auton" },
    );
  }

  const rawTotal = items.reduce((total, item) => total + item.points, 0);
  const score = Math.round(Math.min(100, rawTotal) * 10) / 10;
  return { items, rawTotal, score, capped: rawTotal > 100 };
}

export function calculateOverridePartnerScore(myTeam, partner) {
  return getPartnerScoreBreakdown(myTeam, partner, "override").score;
}

export function generateCoachComment(myTeam, partner, gameMode) {
  if (!myTeam || !partner) return "";
  const isOverride = gameMode === "override" || partner.gameMode === "override";

  if (isOverride) {
    return generateOverrideCoachComment(myTeam, partner);
  }

  const comments = [];

  // Auton synergy / gap fill reasons
  if (myTeam.hasAuton !== "yes" && partner.hasAuton === "yes") {
    comments.push(`Good pick if you need an auton partner — they run a ${partner.autonConsistency || 0}% consistent auton worth about ${partner.autonPoints || 0} pts.`);
  } else if (myTeam.hasAuton === "yes" && partner.hasAuton === "yes") {
    comments.push("Both teams have auton, so you can coordinate routines for the auton bonus.");
  }

  // Drivetrain Speed reasons
  if (myTeam.drivetrainSpeed === "fast" && partner.drivetrainSpeed === "fast") {
    comments.push("Both teams have fast drivetrains, making it easy to move across the field and play fast.");
  } else if (partner.drivetrainSpeed === "fast") {
    comments.push("Their fast drivetrain helps them move quickly and get around defense.");
  } else if (partner.drivetrainSpeed === "slow") {
    comments.push("They have a slower drivetrain, so they rely more on steady scoring.");
  }

  // Matchloader Intake reasons
  if (partner.hasMatchloaderIntake === "yes") {
    const speedText = partner.matchloaderSpeed ? `${partner.matchloaderSpeed} speed` : "reliable";
    comments.push(`They have a ${speedText} matchloader intake to clear blocks quickly.`);
  }

  // Scoring Speed reasons
  if (partner.scoringSpeed === "fast") {
    comments.push("They score fast, which keeps the pressure on the other alliance.");
  }

  // Strategy synergy reasons
  if (myTeam.primaryStrategy === "offense" && partner.primaryStrategy === "defense") {
    comments.push("Good fit: you focus on scoring while they play defense against the other alliance.");
  } else if (myTeam.primaryStrategy === "offense" && partner.primaryStrategy === "balanced") {
    comments.push("Good fit: you play offense and they play balanced, so you can adjust as needed.");
  } else if (myTeam.primaryStrategy === "defense" && partner.primaryStrategy === "offense") {
    comments.push("Good fit: you play defense while they focus on fast scoring.");
  } else if (myTeam.primaryStrategy === "balanced" && partner.primaryStrategy === "balanced") {
    comments.push("Both teams are balanced, so either of you can switch roles mid-match.");
  }

  // End-game parking reasons
  if (partner.doubleParking === "yes") {
    comments.push("They can double park for extra end-game points.");
  } else if (partner.singleParking === "yes") {
    comments.push("They can single park at the end of the match.");
  }

  // De-scoring reasons
  if (partner.deScoring === "yes") {
    comments.push("They can de-score to take points away from the other alliance.");
  }

  return comments.length > 0 ? comments.join(" ") : "Solid overall stats and reliable play.";
}

export function generateOverrideCoachComment(myTeam, partner) {
  if (!myTeam || !partner) return "";
  const comments = [];

  if (myTeam.hasAuton !== "yes" && partner.hasAuton === "yes") {
    comments.push(`Covers your auton gap with a ${partner.autonConsistency || 0}% consistent routine worth about ${partner.autonPoints || 0} pts.`);
  } else if (myTeam.hasAuton === "yes" && partner.hasAuton === "yes") {
    comments.push("Both teams have auton, so you can run matching routines.");
  }

  if (partner.hasToggleAbility === "yes") {
    comments.push("Can use wall toggles for extra bonus points.");
  }

  if (partner.canFlipBlocks === "yes" || partner.canFlipCups === "yes") {
    const flipDetails = [];
    if (partner.canFlipBlocks === "yes") flipDetails.push("blocks");
    if (partner.canFlipCups === "yes") flipDetails.push("cups");
    comments.push(`Can flip ${flipDetails.join(" and ")} on goals to switch points your way.`);
  }

  if (partner.blockScoringSpeed === "fast" || partner.cupScoringSpeed === "fast") {
    comments.push("Fast scoring speed on Override game elements.");
  }

  if (myTeam.primaryStrategy === "offense" && partner.primaryStrategy === "defense") {
    comments.push("Good fit: you focus on scoring while they defend and control wall toggles.");
  }

  return comments.length > 0 ? comments.join(" ") : "Strong overall Override capabilities.";
}
