# SEI 生长模拟系统

固态电解质界面相（Solid Electrolyte Interphase, SEI）生长过程的电化学模拟系统。基于多反应通道模型，实现了电化学沉积、化学自发放电和热分解三种独立反应机制的并行计算。

## ✨ 主要特性

### 🔬 多反应通道模型
- **⚡ 电化学沉积**: 电流驱动的SEI生长，遵循Arrhenius温度依赖关系
- **🔋 化学自发放电**: 开路状态下的缓慢自放电，与外电路电流无关
- **🔥 热分解**: 温度>60°C时有机层分解，伴随CO₂、C₂H₄、H₂气体逸出

### 🔗 双层结构动态演化
- 无机内层（Li₂CO₃, LiF, Li₂O）: 致密、高阻抗
- 有机外层（ROCO₂Li, LiOCH₃, Polymer）: 多孔、低阻抗
- 界面应力驱动的层间交叉扩散
- 离子输运阻抗与厚度正相关

### 📊 数据可视化
- 实时SEI生长动画（锂金属-电解质界面）
- SEI双层结构剖面动画（显示化合物分布）
- 厚度时间序列图表
- 反应通道速率分解显示
- 气体逸出累计量追踪

### 🐳 Docker 部署
- 一键部署，环境隔离
- 数据持久化卷存储
- 健康检查自动恢复

## 🚀 快速开始

### 方式一: Docker Compose 部署（推荐）

```bash
# 启动服务
docker-compose up -d

# 查看日志
docker-compose logs -f

# 停止服务
docker-compose down
```

访问: http://localhost:3000

### 方式二: 本地运行

```bash
# 安装依赖
cd backend
npm install

# 启动服务
node server.js
```

访问: http://localhost:3000

### 方式三: 开发模式

```bash
# 后端（热重载）
cd backend
npm install -g nodemon
nodemon server.js

# 前端直接访问 index.html
```

## 📁 项目结构

```
AI_solo_coder_task_594/
├── backend/
│   ├── server.js          # Express API 服务器
│   ├── seiModel.js        # SEI 生长计算引擎
│   ├── database.js        # SQLite 数据库操作
│   ├── test_model.js      # 模型测试套件
│   ├── package.json       # 后端依赖
│   └── sei_simulation.db  # SQLite 数据库（自动创建）
├── frontend/
│   ├── index.html         # 主页面
│   ├── app.js             # 前端逻辑与Canvas渲染
│   └── style.css          # 样式文件
├── Dockerfile             # Docker镜像构建
├── docker-compose.yml     # Docker Compose配置
└── README.md              # 本文档
```

## 🔧 API 接口

### 状态管理
- `GET /api/state` - 获取当前模拟状态
- `POST /api/parameters` - 设置电化学参数
  ```json
  { "currentDensity": 1.0, "temperature": 25 }
  ```

### 模拟控制
- `POST /api/simulate/start` - 开始模拟
- `POST /api/simulate/stop` - 暂停模拟
- `POST /api/simulate/reset` - 重置模拟（清空时间序列）

### 数据获取
- `GET /api/timeseries?limit=500` - 获取厚度时间序列数据
- `POST /api/snapshot` - 保存当前快照
- `GET /api/snapshots?limit=100` - 获取历史快照

## 🧪 模型验证

运行测试套件验证模型物理正确性:

```bash
cd backend
node test_model.js
```

**29项测试全覆盖**:
- ✅ 反应通道分离验证
- ✅ 开路自发放电验证
- ✅ 高温热分解与气体逸出
- ✅ 界面耦合与交叉扩散
- ✅ 数据结构完整性

## ⚡ 界面稳定性优化策略

### 1. 电流密度控制策略

#### 🔬 原理
SEI生长速率与电流密度呈正相关，但过高的电流会导致:
- SEI结构疏松、力学性能差
- 锂枝晶生长风险增加
- 有机/无机比例失衡

#### ✅ 优化建议
| 应用场景 | 推荐电流密度 | 预期效果 |
|---------|-------------|---------|
| 电池化成 | 0.1-0.5 mA/cm² | 形成致密均匀SEI |
| 正常循环 | 1-2 mA/cm² | 平衡SEI生长与性能 |
| 快充模式 | <3 mA/cm² | 避免SEI快速增厚 |

#### 💡 实现机制
```javascript
// 电流效率因子随电流密度衰减
currentEfficiency = baseEfficiency * Math.exp(-currentDensity / 5);
```

### 2. 温度窗口管理

#### 🔬 原理
- **低温**（<0°C）: 反应动力学缓慢，SEI薄且不完整
- **室温**（25-45°C）: 最优SEI形成温度窗口
- **高温**（>60°C）: 有机层热分解，SEI阻抗上升

#### ✅ 优化建议
| 温度区间 | SEI行为 | 操作策略 |
|---------|---------|---------|
| <0°C | SEI形成受阻 | 预热后再化成 |
| 25-45°C | 双层结构稳定 | 正常充放电 |
| 50-60°C | 有机层开始软化 | 降低充放电速率 |
| >60°C | 有机层分解产气 | 启动热管理降温 |

#### 💡 实现机制
```javascript
// 60°C以上触发热分解
if (temperature > 60) {
  decompositionRate = baseRate * arrheniusFactor;
  organicThickness -= decompositionRate * dt;
  gasEvolution += decompositionRate * gasEfficiency;
}
```

### 3. 界面应力调控

#### 🔬 原理
SEI双层厚度不匹配产生界面应力:
```
应力 ∝ |无机层厚度 - 有机层厚度|
```
高应力导致:
- SEI开裂剥落
- 界面阻抗波动
- 新鲜锂表面持续暴露

#### ✅ 优化策略
1. **应力释放机制**: 允许层间交叉扩散
   ```javascript
   crossDiffusion = couplingStrength * interfaceStress;
   inorganicThickness -= crossDiffusion * dt;
   organicThickness += crossDiffusion * dt;
   ```

2. **厚度比例控制**: 维持无机/有机 ≈ 1:1
   - 过薄无机层: 保护不足
   - 过厚有机层: 阻抗过高

3. **脉冲充放电**: 间隔恢复界面平衡
   - 充电5s → 休止2s → 放电5s

### 4. 气体逸出管理

#### 🔬 原理
高温下有机层分解产生:
- **CO₂ (50%)**: 碳酸酯分解主产物
- **C₂H₄ (30%)**: 乙烯，聚合物链断裂
- **H₂ (20%)**: 氢气，溶剂还原副反应

#### ✅ 危害与对策
| 气体 | 危害 | 对策 |
|-----|------|------|
| CO₂ | 电池鼓胀 | 监测压力，设计排气阀 |
| C₂H₄ | 可燃气体 | 控制温度<60°C |
| H₂ | 爆炸风险 | 化成阶段充分排气 |

#### 💡 监测指标
```
气体逸出速率阈值: <0.1 nm/s
超过阈值触发: 1)降温 2)暂停充电 3)预警
```

### 5. 时间序列数据分析

#### 🔬 关键诊断指标

| 指标 | 健康范围 | 异常含义 |
|-----|---------|---------|
| 无机层增长率 | 0.01-0.1 nm/s | 过快→电流过大 |
| 有机层增长率 | 0.01-0.08 nm/s | 负增长→热分解 |
| 界面扩散速率 | <0.005 nm/s | 过高→应力过大 |
| 总阻抗增长 | <5%/100循环 | 过快→SEI劣化 |

#### ✅ 预测性维护
基于时间序列数据建立:
1. SEI生长速率趋势分析
2. 异常模式识别（突变点检测）
3. 剩余寿命预测（RUL）

## 📈 模拟参数参考

| 参数 | 最小值 | 默认值 | 最大值 | 单位 |
|-----|-------|-------|-------|------|
| 电流密度 | 0 | 1.0 | 5.0 | mA/cm² |
| 温度 | 0 | 25 | 80 | °C |
| 初始无机层 | - | 0.5 | - | nm |
| 初始有机层 | - | 0.3 | - | nm |

## 🔬 科学依据

本模型基于以下电化学理论:
1. **Arrhenius方程**: 反应速率的温度依赖
2. **Butler-Volmer动力学**: 电化学反应速率
3. **Fick第一定律**: 离子扩散输运
4. **SEI双层结构模型**: 经典无机-有机分层理论

## 📝 参考文献

1. Verma, P., et al. (2010). A review of the features and contributions of the solid electrolyte interphase in Li-ion batteries.
2. Aurbach, D. (2000). Review of selected electrode-solution interactions which determine the performance of Li and Li ion batteries.
3. Zhang, X., et al. (2020). SEI Layer Formation on Lithium Metal Anodes: A Review.

## 🤝 贡献

欢迎提交 Issue 和 Pull Request！

## 📄 许可证

MIT License
