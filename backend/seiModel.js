const R = 8.314;
const F = 96485;

const INORGANIC_COMPOUNDS = ['Li2CO3', 'LiF', 'Li2O'];
const ORGANIC_COMPOUNDS = ['ROCO2Li', 'LiOCH3', 'Polymer'];
const GAS_PRODUCTS = ['CO2', 'C2H4', 'H2'];

const MODEL_PARAMS = {
  electrodeposition: {
    inorganicBaseRate: 0.05,
    organicBaseRate: 0.056,
    activationEnergy: 20000,
    currentEfficiency: 0.85
  },
  selfDischarge: {
    inorganicBaseRate: 0.003,
    organicBaseRate: 0.002,
    activationEnergy: 25000,
    openCircuitVoltage: 0.05
  },
  thermalDecomposition: {
    onsetTemperature: 60,
    activationEnergy: 40000,
    gasEvolutionEfficiency: 0.7,
    baseRate: 0.08
  },
  interface: {
    ionTransportResistance: 0.1,
    crossDiffusionCoeff: 0.001,
    couplingStrength: 0.15
  }
};

function arrheniusRate(baseRate, temperature, activationEnergy) {
  return baseRate * Math.exp(-activationEnergy / (R * temperature));
}

function relativeRateAtTemp(temperature, activationEnergy, refTemp = 298.15) {
  return arrheniusRate(1, temperature, activationEnergy) / arrheniusRate(1, refTemp, activationEnergy);
}

function electrodepositionChannel(state, currentDensity, T, dt) {
  if (currentDensity <= 0) {
    return { inorganicGrowth: 0, organicGrowth: 0, compositionShift: { inorganic: 0, organic: 0 } };
  }
  
  const tempFactor = arrheniusRate(1, T, MODEL_PARAMS.electrodeposition.activationEnergy);
  const currentEffect = currentDensity * MODEL_PARAMS.electrodeposition.currentEfficiency;
  
  const inorganicGrowth = MODEL_PARAMS.electrodeposition.inorganicBaseRate * currentEffect * tempFactor * dt;
  const organicGrowth = MODEL_PARAMS.electrodeposition.organicBaseRate * currentEffect * tempFactor * dt;
  
  const currentInfluence = (currentDensity - 1.0) / 4;
  
  return {
    inorganicGrowth,
    organicGrowth,
    compositionShift: {
      inorganic: currentInfluence,
      organic: currentInfluence * 0.5
    }
  };
}

function selfDischargeChannel(state, T, dt) {
  const tempFactor = arrheniusRate(1, T, MODEL_PARAMS.selfDischarge.activationEnergy);
  
  const seiResistance = state.inorganicThickness * MODEL_PARAMS.interface.ionTransportResistance;
  const resistanceFactor = 1 / (1 + seiResistance);
  
  const inorganicGrowth = MODEL_PARAMS.selfDischarge.inorganicBaseRate * tempFactor * resistanceFactor * dt;
  const organicGrowth = MODEL_PARAMS.selfDischarge.organicBaseRate * tempFactor * resistanceFactor * dt;
  
  return {
    inorganicGrowth,
    organicGrowth,
    compositionShift: {
      inorganic: 0.05,
      organic: -0.02
    }
  };
}

function thermalDecompositionChannel(state, temperature, T, dt) {
  if (temperature < MODEL_PARAMS.thermalDecomposition.onsetTemperature) {
    return {
      organicDecomposition: 0,
      gasEvolution: {},
      compositionShift: 0
    };
  }
  
  const excessTemp = temperature - MODEL_PARAMS.thermalDecomposition.onsetTemperature;
  const tempFactor = relativeRateAtTemp(T, MODEL_PARAMS.thermalDecomposition.activationEnergy);
  
  const decompositionBase = MODEL_PARAMS.thermalDecomposition.baseRate * excessTemp * tempFactor;
  const thicknessFactor = Math.min(1, state.organicThickness / 0.5);
  
  const organicDecomposition = decompositionBase * thicknessFactor * dt;
  
  const gasEfficiency = MODEL_PARAMS.thermalDecomposition.gasEvolutionEfficiency;
  const gasEvolution = {
    CO2: organicDecomposition * gasEfficiency * 0.5,
    C2H4: organicDecomposition * gasEfficiency * 0.3,
    H2: organicDecomposition * gasEfficiency * 0.2
  };
  
  return {
    organicDecomposition,
    gasEvolution,
    compositionShift: excessTemp / 20
  };
}

function interfaceCoupling(state, dt) {
  const totalThickness = state.inorganicThickness + state.organicThickness;
  const interfaceStress = Math.abs(state.inorganicThickness - state.organicThickness) / totalThickness;
  
  const crossDiffusion = MODEL_PARAMS.interface.crossDiffusionCoeff * interfaceStress * dt;
  
  return {
    inorganicToOrganic: Math.min(crossDiffusion, state.inorganicThickness * 0.01),
    organicToInorganic: Math.min(crossDiffusion * 0.5, state.organicThickness * 0.005)
  };
}

function updateComposition(composition, baseRatios, shiftAmount, compoundInfluences) {
  return composition.map((comp, i) => {
    let newRatio = baseRatios[i] + shiftAmount * (compoundInfluences[i] || 0);
    return {
      compound: comp.compound,
      ratio: Math.max(0.05, Math.min(0.7, newRatio))
    };
  });
}

function normalizeComposition(composition) {
  const total = composition.reduce((sum, c) => sum + c.ratio, 0);
  return composition.map(c => ({
    ...c,
    ratio: c.ratio / total
  }));
}

function calculateSEIGrowth(state, currentDensity, temperature, dt) {
  const T = temperature + 273.15;
  
  const electroResult = electrodepositionChannel(state, currentDensity, T, dt);
  const selfDischargeResult = selfDischargeChannel(state, T, dt);
  const decompositionResult = thermalDecompositionChannel(state, temperature, T, dt);
  const couplingResult = interfaceCoupling(state, dt);
  
  state.reactionChannels = {
    electrodeposition: {
      inorganic: electroResult.inorganicGrowth,
      organic: electroResult.organicGrowth
    },
    selfDischarge: {
      inorganic: selfDischargeResult.inorganicGrowth,
      organic: selfDischargeResult.organicGrowth
    },
    decomposition: {
      organic: -decompositionResult.organicDecomposition
    }
  };
  
  let inorganicNetGrowth = electroResult.inorganicGrowth + selfDischargeResult.inorganicGrowth;
  let organicNetGrowth = electroResult.organicGrowth + selfDischargeResult.organicGrowth - decompositionResult.organicDecomposition;
  
  inorganicNetGrowth += couplingResult.organicToInorganic - couplingResult.inorganicToOrganic;
  organicNetGrowth += couplingResult.inorganicToOrganic - couplingResult.organicToInorganic;
  
  const minInorganic = 0.1;
  const minOrganic = decompositionResult.organicDecomposition > 0 ? 0.02 : 0.05;
  
  state.inorganicThickness = Math.max(minInorganic, state.inorganicThickness + inorganicNetGrowth);
  state.organicThickness = Math.max(minOrganic, state.organicThickness + organicNetGrowth);
  
  if (!state.gasEvolution) {
    state.gasEvolution = { CO2: 0, C2H4: 0, H2: 0 };
  }
  GAS_PRODUCTS.forEach(gas => {
    state.gasEvolution[gas] = (state.gasEvolution[gas] || 0) + (decompositionResult.gasEvolution[gas] || 0);
  });
  
  const tempInfluence = (temperature - 25) / 50;
  const currentInfluence = (currentDensity - 1.0) / 4;
  
  const inorganicBase = [0.4, 0.35, 0.25];
  const inorganicInfluences = [0.1, -0.1, 0.05];
  state.inorganicComposition = INORGANIC_COMPOUNDS.map((compound, i) => {
    let ratio = inorganicBase[i];
    ratio += tempInfluence * inorganicInfluences[i];
    ratio += currentInfluence * inorganicInfluences[i];
    return { compound, ratio: Math.max(0.1, Math.min(0.6, ratio)) };
  });
  state.inorganicComposition = normalizeComposition(state.inorganicComposition);
  
  const organicBase = [0.35, 0.3, 0.35];
  const organicInfluences = [-0.08, 0, 0.1];
  state.organicComposition = ORGANIC_COMPOUNDS.map((compound, i) => {
    let ratio = organicBase[i];
    ratio += tempInfluence * organicInfluences[i];
    ratio -= decompositionResult.compositionShift * (i < 2 ? 0.1 : 0);
    return { compound, ratio: Math.max(0.05, Math.min(0.6, ratio)) };
  });
  state.organicComposition = normalizeComposition(state.organicComposition);
  
  state.simulationTime += dt;
  
  return state;
}

function createInitialState() {
  return {
    simulationTime: 0,
    inorganicThickness: 0.5,
    organicThickness: 0.3,
    inorganicComposition: INORGANIC_COMPOUNDS.map((compound, i) => ({
      compound,
      ratio: [0.4, 0.35, 0.25][i]
    })),
    organicComposition: ORGANIC_COMPOUNDS.map((compound, i) => ({
      compound,
      ratio: [0.35, 0.3, 0.35][i]
    })),
    gasEvolution: { CO2: 0, C2H4: 0, H2: 0 },
    reactionChannels: {
      electrodeposition: { inorganic: 0, organic: 0 },
      selfDischarge: { inorganic: 0, organic: 0 },
      decomposition: { organic: 0 }
    }
  };
}

module.exports = {
  calculateSEIGrowth,
  createInitialState,
  MODEL_PARAMS,
  GAS_PRODUCTS
};
