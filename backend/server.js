const express = require('express');
const cors = require('cors');
const path = require('path');
const { saveParameter, saveSnapshot, getSnapshots, getParameters, saveTimeseries, getTimeseries, clearTimeseries } = require('./database');
const { calculateSEIGrowth, createInitialState } = require('./seiModel');

const app = express();
const PORT = 3000;
const TIMESERIES_INTERVAL = 10;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../frontend')));

let simulationState = createInitialState();
let isSimulating = false;
let simulationInterval = null;
let timeseriesCounter = 0;
let currentDensity = 1.0;
let temperature = 25;

app.get('/api/state', (req, res) => {
  res.json({
    ...simulationState,
    currentDensity,
    temperature,
    isSimulating
  });
});

app.post('/api/parameters', (req, res) => {
  currentDensity = parseFloat(req.body.currentDensity);
  temperature = parseFloat(req.body.temperature);
  
  saveParameter(currentDensity, temperature)
    .then(id => res.json({ success: true, id, currentDensity, temperature }))
    .catch(err => res.status(500).json({ error: err.message }));
});

app.post('/api/simulate/start', (req, res) => {
  if (isSimulating) {
    return res.json({ success: true, message: 'Already running' });
  }
  
  isSimulating = true;
  const dt = 0.1;
  
  simulationInterval = setInterval(() => {
    simulationState = calculateSEIGrowth(simulationState, currentDensity, temperature, dt);
    
    timeseriesCounter++;
    if (timeseriesCounter % TIMESERIES_INTERVAL === 0) {
      saveTimeseries(simulationState, currentDensity, temperature).catch(err => {
        console.error('Error saving timeseries:', err);
      });
    }
  }, 100);
  
  res.json({ success: true, message: 'Simulation started' });
});

app.post('/api/simulate/stop', (req, res) => {
  isSimulating = false;
  if (simulationInterval) {
    clearInterval(simulationInterval);
    simulationInterval = null;
  }
  res.json({ success: true, message: 'Simulation stopped' });
});

app.post('/api/simulate/reset', async (req, res) => {
  isSimulating = false;
  if (simulationInterval) {
    clearInterval(simulationInterval);
    simulationInterval = null;
  }
  timeseriesCounter = 0;
  simulationState = createInitialState();
  
  try {
    await clearTimeseries();
  } catch (err) {
    console.error('Error clearing timeseries:', err);
  }
  
  res.json({ success: true, state: simulationState });
});

app.get('/api/timeseries', (req, res) => {
  const limit = parseInt(req.query.limit) || 500;
  getTimeseries(limit)
    .then(data => res.json(data))
    .catch(err => res.status(500).json({ error: err.message }));
});

app.post('/api/snapshot', (req, res) => {
  const snapshotData = {
    ...simulationState,
    currentDensity,
    temperature
  };
  
  saveSnapshot(snapshotData)
    .then(id => res.json({ success: true, id }))
    .catch(err => res.status(500).json({ error: err.message }));
});

app.get('/api/snapshots', (req, res) => {
  const limit = parseInt(req.query.limit) || 100;
  getSnapshots(limit)
    .then(snapshots => res.json(snapshots))
    .catch(err => res.status(500).json({ error: err.message }));
});

app.get('/api/parameters', (req, res) => {
  const limit = parseInt(req.query.limit) || 50;
  getParameters(limit)
    .then(params => res.json(params))
    .catch(err => res.status(500).json({ error: err.message }));
});

app.listen(PORT, () => {
  console.log(`SEI Simulation Server running on http://localhost:${PORT}`);
});
