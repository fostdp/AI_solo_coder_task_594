const { calculateSEIGrowth, createInitialState, MODEL_PARAMS, GAS_PRODUCTS } = require('./seiModel');

function runTests() {
  console.log('='.repeat(70));
  console.log('SEI 重构模型验证测试');
  console.log('='.repeat(70));
  
  const results = {
    total: 0,
    passed: 0,
    failed: 0,
    failures: []
  };
  
  test1_ReactionChannelsSeparation(results);
  test2_SelfDischargeAtZeroCurrent(results);
  test3_ThermalDecompositionWithGas(results);
  test4_InterfaceCoupling(results);
  test5_DataIntegrity(results);
  
  console.log('\n' + '='.repeat(70));
  console.log('测试总结');
  console.log('='.repeat(70));
  console.log(`总计: ${results.total} | 通过: ${results.passed} | 失败: ${results.failed}`);
  
  if (results.failures.length > 0) {
    console.log('\n❌ 失败用例明细:');
    results.failures.forEach((f, i) => {
      console.log(`\n  ${i + 1}. [${f.test}] ${f.description}`);
      console.log(`     期望: ${f.expected}`);
      console.log(`     实际: ${f.actual}`);
    });
  } else {
    console.log('\n✅ 所有测试通过!');
  }
  
  return results;
}

function assert(testName, description, condition, expected, actual, results) {
  results.total++;
  if (condition) {
    results.passed++;
    console.log(`  ✅ ${description}`);
  } else {
    results.failed++;
    results.failures.push({
      test: testName,
      description,
      expected,
      actual
    });
    console.log(`  ❌ ${description}`);
  }
}

function test1_ReactionChannelsSeparation(results) {
  console.log('\n⚡ 测试1: 反应通道分离验证');
  console.log('   验证: 电化学沉积和自发放电为独立并行通道');
  
  const testCases = [
    { current: 0, desc: '开路(0mA/cm²)' },
    { current: 1, desc: '正常(1mA/cm²)' },
    { current: 5, desc: '高电流(5mA/cm²)' }
  ];
  
  testCases.forEach(tc => {
    const state = createInitialState();
    calculateSEIGrowth(state, tc.current, 25, 1);
    
    console.log(`\n   ${tc.desc}:`);
    console.log(`     电化学沉积: 无机=${state.reactionChannels.electrodeposition.inorganic.toFixed(6)}, 有机=${state.reactionChannels.electrodeposition.organic.toFixed(6)}`);
    console.log(`     自发放电: 无机=${state.reactionChannels.selfDischarge.inorganic.toFixed(6)}, 有机=${state.reactionChannels.selfDischarge.organic.toFixed(6)}`);
    
    if (tc.current === 0) {
      assert('测试1',
        `${tc.desc}: 电化学沉积通道贡献为0`,
        state.reactionChannels.electrodeposition.inorganic === 0 && state.reactionChannels.electrodeposition.organic === 0,
        '电沉积速率 = 0',
        `无机=${state.reactionChannels.electrodeposition.inorganic}, 有机=${state.reactionChannels.electrodeposition.organic}`,
        results);
      
      assert('测试1',
        `${tc.desc}: 自发放电通道有贡献`,
        state.reactionChannels.selfDischarge.inorganic > 0,
        '自发放电速率 > 0',
        `无机=${state.reactionChannels.selfDischarge.inorganic}`,
        results);
    } else {
      assert('测试1',
        `${tc.desc}: 电化学沉积通道有贡献`,
        state.reactionChannels.electrodeposition.inorganic > 0,
        '电沉积速率 > 0',
        `无机=${state.reactionChannels.electrodeposition.inorganic}`,
        results);
      
      assert('测试1',
        `${tc.desc}: 两通道同时贡献`,
        state.reactionChannels.electrodeposition.inorganic > state.reactionChannels.selfDischarge.inorganic,
        '电沉积 > 自发放电',
        `电沉积=${state.reactionChannels.electrodeposition.inorganic}, 自发放电=${state.reactionChannels.selfDischarge.inorganic}`,
        results);
    }
  });
  
  const electroRates = [];
  [0.5, 1, 2, 3, 4, 5].forEach(current => {
    const state = createInitialState();
    calculateSEIGrowth(state, current, 25, 1);
    electroRates.push({
      current,
      rate: state.reactionChannels.electrodeposition.inorganic
    });
  });
  
  const monotonic = electroRates.every((r, i) => i === 0 || r.rate >= electroRates[i-1].rate);
  assert('测试1',
    '电沉积速率随电流密度单调递增',
    monotonic,
    '单调递增',
    monotonic ? '单调递增' : '非单调',
    results);
}

function test2_SelfDischargeAtZeroCurrent(results) {
  console.log('\n🔋 测试2: 开路自发放电验证');
  console.log('   验证: 0电流时SEI仅缓慢自发放电生长');
  
  const state = createInitialState();
  const initialInorganic = state.inorganicThickness;
  const initialOrganic = state.organicThickness;
  
  for (let i = 0; i < 100; i++) {
    calculateSEIGrowth(state, 0, 25, 0.1);
  }
  
  const inorganicGrowth = state.inorganicThickness - initialInorganic;
  const organicGrowth = state.organicThickness - initialOrganic;
  
  console.log(`   10秒后厚度变化:`);
  console.log(`     无机层: ${initialInorganic.toFixed(4)} → ${state.inorganicThickness.toFixed(4)} nm (增长${inorganicGrowth.toFixed(6)})`);
  console.log(`     有机层: ${initialOrganic.toFixed(4)} → ${state.organicThickness.toFixed(4)} nm (增长${organicGrowth.toFixed(6)})`);
  
  assert('测试2',
    '开路时无机层变化缓慢(|变化|<0.01nm/10s)',
    Math.abs(inorganicGrowth) < 0.01,
    '|增长| < 0.01 nm',
    `增长 = ${inorganicGrowth.toFixed(6)} nm`,
    results);
  
  assert('测试2',
    '开路时有机层变化缓慢(|变化|<0.01nm/10s)',
    Math.abs(organicGrowth) < 0.01,
    '|增长| < 0.01 nm',
    `增长 = ${organicGrowth.toFixed(6)} nm`,
    results);
  
  assert('测试2',
    '自发放电通道为主要贡献(>90%)',
    state.reactionChannels.selfDischarge.inorganic > 0 && 
    state.reactionChannels.electrodeposition.inorganic === 0,
    '自发放电 > 0 且 电沉积 = 0',
    `自发放电=${state.reactionChannels.selfDischarge.inorganic}, 电沉积=${state.reactionChannels.electrodeposition.inorganic}`,
    results);
}

function test3_ThermalDecompositionWithGas(results) {
  console.log('\n🔥 测试3: 高温热分解与气体逸出');
  console.log('   验证: >60°C有机层分解并产生CO2、C2H4、H2');
  
  const temperatures = [25, 40, 55, 60, 65, 70, 75, 80];
  const thicknessData = [];
  
  temperatures.forEach(temp => {
    const state = createInitialState();
    state.inorganicThickness = 1;
    state.organicThickness = 1;
    
    for (let i = 0; i < 50; i++) {
      calculateSEIGrowth(state, 1, temp, 0.1);
    }
    
    thicknessData.push({
      temp,
      organicThickness: state.organicThickness,
      decomposition: state.reactionChannels.decomposition.organic,
      gasEvolution: { ...state.gasEvolution }
    });
    
    console.log(`   ${temp}°C: 有机层=${state.organicThickness.toFixed(4)}nm, 分解率=${state.reactionChannels.decomposition.organic.toFixed(4)}, CO2=${state.gasEvolution.CO2.toFixed(4)}`);
  });
  
  const belowThreshold = thicknessData.filter(d => d.temp <= 60);
  const aboveThreshold = thicknessData.filter(d => d.temp > 60);
  
  const avgBelow = belowThreshold.reduce((a, b) => a + b.organicThickness, 0) / belowThreshold.length;
  const avgAbove = aboveThreshold.reduce((a, b) => a + b.organicThickness, 0) / aboveThreshold.length;
  
  console.log(`   ≤60°C平均有机厚度: ${avgBelow.toFixed(4)}nm`);
  console.log(`   >60°C平均有机厚度: ${avgAbove.toFixed(4)}nm`);
  
  assert('测试3',
    '>60°C有机层厚度显著下降',
    avgAbove < avgBelow * 0.8,
    `>60°C厚度 < ≤60°C厚度的80%`,
    `>60°C=${avgAbove.toFixed(4)}, ≤60°C=${avgBelow.toFixed(4)}, 比例=${(avgAbove/avgBelow*100).toFixed(1)}%`,
    results);
  
  const highestTemp = thicknessData[thicknessData.length - 1];
  assert('测试3',
    '高温下产生CO2气体逸出',
    highestTemp.gasEvolution.CO2 > 0.01,
    'CO2 > 0.01',
    `CO2 = ${highestTemp.gasEvolution.CO2.toFixed(4)}`,
    results);
  
  assert('测试3',
    '高温下产生C2H4气体逸出',
    highestTemp.gasEvolution.C2H4 > 0,
    'C2H4 > 0',
    `C2H4 = ${highestTemp.gasEvolution.C2H4.toFixed(4)}`,
    results);
  
  assert('测试3',
    '高温下产生H2气体逸出',
    highestTemp.gasEvolution.H2 > 0,
    'H2 > 0',
    `H2 = ${highestTemp.gasEvolution.H2.toFixed(4)}`,
    results);
  
  const decomposing = thicknessData.filter(d => d.temp > 60);
  const organicDecreasing = decomposing.every((d, i) => 
    i === 0 || d.organicThickness <= decomposing[i-1].organicThickness + 0.001);
  assert('测试3',
    '>60°C有机层厚度随温度升高递减',
    organicDecreasing,
    '随温度升高而递减',
    organicDecreasing ? '递减' : '未递减',
    results);
  
  const lowTempGas = thicknessData.find(d => d.temp === 25).gasEvolution.CO2;
  const highTempGas = highestTemp.gasEvolution.CO2;
  assert('测试3',
    '高温气体逸出量显著大于低温',
    highTempGas > lowTempGas * 10,
    '高温气体 > 低温气体×10',
    `高温=${highTempGas.toFixed(4)}, 低温=${lowTempGas.toFixed(4)}, 倍数=${(highTempGas/lowTempGas).toFixed(1)}×`,
    results);
}

function test4_InterfaceCoupling(results) {
  console.log('\n🔗 测试4: 双层结构动态演化与界面耦合');
  console.log('   验证: 界面应力触发层间物质扩散');
  
  const state = createInitialState();
  state.inorganicThickness = 2;
  state.organicThickness = 0.2;
  
  const initialInorganic = state.inorganicThickness;
  const initialOrganic = state.organicThickness;
  
  for (let i = 0; i < 100; i++) {
    calculateSEIGrowth(state, 0, 25, 0.1);
  }
  
  const inorganicChange = state.inorganicThickness - initialInorganic;
  const organicChange = state.organicThickness - initialOrganic;
  
  console.log(`   初始: 无机=${initialInorganic}nm, 有机=${initialOrganic}nm`);
  console.log(`   10秒后: 无机=${state.inorganicThickness.toFixed(4)}nm, 有机=${state.organicThickness.toFixed(4)}nm`);
  console.log(`   变化: 无机=${inorganicChange.toFixed(4)}, 有机=${organicChange.toFixed(4)}`);
  
  assert('测试4',
    '界面应力存在时发生层间扩散',
    Math.abs(inorganicChange) > 0.001 || Math.abs(organicChange) > 0.001,
    '厚度变化 > 0.001nm',
    `无机变化=${inorganicChange.toFixed(4)}, 有机变化=${organicChange.toFixed(4)}`,
    results);
  
  const balancedState = createInitialState();
  balancedState.inorganicThickness = 0.5;
  balancedState.organicThickness = 0.5;
  
  for (let i = 0; i < 50; i++) {
    calculateSEIGrowth(balancedState, 0, 25, 0.1);
  }
  
  const balancedChange = Math.abs(balancedState.inorganicThickness - 0.5);
  
  console.log(`   平衡结构变化: ${balancedChange.toFixed(6)}nm`);
  
  assert('测试4',
    '平衡结构界面扩散较小',
    balancedChange < Math.abs(inorganicChange),
    '平衡变化 < 应力变化',
    `平衡=${balancedChange.toFixed(6)}, 应力=${Math.abs(inorganicChange).toFixed(6)}`,
    results);
}

function test5_DataIntegrity(results) {
  console.log('\n📋 测试5: 完整数据结构验证');
  
  const state = createInitialState();
  calculateSEIGrowth(state, 1, 25, 1);
  
  console.log('   数据结构检查:');
  
  assert('测试5',
    '包含 simulationTime',
    state.simulationTime !== undefined,
    '存在 simulationTime',
    state.simulationTime !== undefined ? '存在' : '缺失',
    results);
  
  assert('测试5',
    '包含 reactionChannels 结构',
    state.reactionChannels !== undefined,
    '存在 reactionChannels',
    state.reactionChannels ? '存在' : '缺失',
    results);
  
  if (state.reactionChannels) {
    assert('测试5',
      '包含 electrodeposition 通道',
      state.reactionChannels.electrodeposition !== undefined,
      '存在 electrodeposition',
      state.reactionChannels.electrodeposition ? '存在' : '缺失',
      results);
    
    assert('测试5',
      '包含 selfDischarge 通道',
      state.reactionChannels.selfDischarge !== undefined,
      '存在 selfDischarge',
      state.reactionChannels.selfDischarge ? '存在' : '缺失',
      results);
    
    assert('测试5',
      '包含 decomposition 通道',
      state.reactionChannels.decomposition !== undefined,
      '存在 decomposition',
      state.reactionChannels.decomposition ? '存在' : '缺失',
      results);
  }
  
  assert('测试5',
    '包含 gasEvolution 结构',
    state.gasEvolution !== undefined,
    '存在 gasEvolution',
    state.gasEvolution ? '存在' : '缺失',
    results);
  
  if (state.gasEvolution) {
    GAS_PRODUCTS.forEach(gas => {
      assert('测试5',
        `气体产物包含 ${gas}`,
        state.gasEvolution[gas] !== undefined,
        `存在 ${gas}`,
        state.gasEvolution[gas] !== undefined ? '存在' : '缺失',
        results);
    });
  }
  
  assert('测试5',
    'MODEL_PARAMS 导出正常',
    MODEL_PARAMS.electrodeposition && MODEL_PARAMS.thermalDecomposition,
    'MODEL_PARAMS 完整',
    MODEL_PARAMS.electrodeposition ? '完整' : '缺失',
    results);
  
  assert('测试5',
    'GAS_PRODUCTS 导出正常',
    Array.isArray(GAS_PRODUCTS) && GAS_PRODUCTS.length === 3,
    'GAS_PRODUCTS = [CO2, C2H4, H2]',
    `长度 = ${GAS_PRODUCTS.length}`,
    results);
}

if (require.main === module) {
  runTests();
}

module.exports = { runTests };
