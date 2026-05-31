const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.join(__dirname, 'sei_simulation.db');
const db = new sqlite3.Database(dbPath);

db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS parameters (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    current_density REAL NOT NULL,
    temperature REAL NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS sei_snapshots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    simulation_time REAL NOT NULL,
    inorganic_thickness REAL NOT NULL,
    organic_thickness REAL NOT NULL,
    inorganic_composition TEXT NOT NULL,
    organic_composition TEXT NOT NULL,
    current_density REAL NOT NULL,
    temperature REAL NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`, () => {
    db.run(`PRAGMA table_info(sei_snapshots)`, (err, rows) => {
      const columns = rows ? rows.map(r => r.name) : [];
      if (!columns.includes('gas_evolution')) {
        db.run(`ALTER TABLE sei_snapshots ADD COLUMN gas_evolution TEXT`);
      }
      if (!columns.includes('reaction_channels')) {
        db.run(`ALTER TABLE sei_snapshots ADD COLUMN reaction_channels TEXT`);
      }
    });
  });

  db.run(`CREATE TABLE IF NOT EXISTS sei_timeseries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    simulation_time REAL NOT NULL,
    inorganic_thickness REAL NOT NULL,
    organic_thickness REAL NOT NULL,
    li2co3_ratio REAL NOT NULL,
    lif_ratio REAL NOT NULL,
    li2o_ratio REAL NOT NULL,
    roco2li_ratio REAL NOT NULL,
    lioch3_ratio REAL NOT NULL,
    polymer_ratio REAL NOT NULL,
    current_density REAL NOT NULL,
    temperature REAL NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);
});

function saveParameter(currentDensity, temperature) {
  return new Promise((resolve, reject) => {
    db.run(
      'INSERT INTO parameters (current_density, temperature) VALUES (?, ?)',
      [currentDensity, temperature],
      function(err) {
        if (err) reject(err);
        else resolve(this.lastID);
      }
    );
  });
}

function saveSnapshot(data) {
  return new Promise((resolve, reject) => {
    db.run(
      `INSERT INTO sei_snapshots 
       (simulation_time, inorganic_thickness, organic_thickness, 
        inorganic_composition, organic_composition, current_density, temperature,
        gas_evolution, reaction_channels) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.simulationTime,
        data.inorganicThickness,
        data.organicThickness,
        JSON.stringify(data.inorganicComposition),
        JSON.stringify(data.organicComposition),
        data.currentDensity,
        data.temperature,
        JSON.stringify(data.gasEvolution || {}),
        JSON.stringify(data.reactionChannels || {})
      ],
      function(err) {
        if (err) reject(err);
        else resolve(this.lastID);
      }
    );
  });
}

function getSnapshots(limit = 100) {
  return new Promise((resolve, reject) => {
    db.all(
      'SELECT * FROM sei_snapshots ORDER BY created_at DESC LIMIT ?',
      [limit],
      (err, rows) => {
        if (err) reject(err);
        else resolve(rows.map(row => ({
          ...row,
          inorganicComposition: JSON.parse(row.inorganic_composition),
          organicComposition: JSON.parse(row.organic_composition),
          gasEvolution: row.gas_evolution ? JSON.parse(row.gas_evolution) : {},
          reactionChannels: row.reaction_channels ? JSON.parse(row.reaction_channels) : {}
        })));
      }
    );
  });
}

function getParameters(limit = 50) {
  return new Promise((resolve, reject) => {
    db.all(
      'SELECT * FROM parameters ORDER BY created_at DESC LIMIT ?',
      [limit],
      (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      }
    );
  });
}

function saveTimeseries(state, currentDensity, temperature) {
  return new Promise((resolve, reject) => {
    const inorganicComp = {};
    state.inorganicComposition.forEach(c => inorganicComp[c.compound] = c.ratio);
    const organicComp = {};
    state.organicComposition.forEach(c => organicComp[c.compound] = c.ratio);
    
    db.run(
      `INSERT INTO sei_timeseries 
       (simulation_time, inorganic_thickness, organic_thickness,
        li2co3_ratio, lif_ratio, li2o_ratio,
        roco2li_ratio, lioch3_ratio, polymer_ratio,
        current_density, temperature)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        state.simulationTime,
        state.inorganicThickness,
        state.organicThickness,
        inorganicComp['Li2CO3'] || 0,
        inorganicComp['LiF'] || 0,
        inorganicComp['Li2O'] || 0,
        organicComp['ROCO2Li'] || 0,
        organicComp['LiOCH3'] || 0,
        organicComp['Polymer'] || 0,
        currentDensity,
        temperature
      ],
      function(err) {
        if (err) reject(err);
        else resolve(this.lastID);
      }
    );
  });
}

function getTimeseries(limit = 500) {
  return new Promise((resolve, reject) => {
    db.all(
      'SELECT * FROM sei_timeseries ORDER BY simulation_time ASC LIMIT ?',
      [limit],
      (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      }
    );
  });
}

function clearTimeseries() {
  return new Promise((resolve, reject) => {
    db.run('DELETE FROM sei_timeseries', function(err) {
      if (err) reject(err);
      else resolve({ deleted: this.changes });
    });
  });
}

module.exports = {
  saveParameter,
  saveSnapshot,
  getSnapshots,
  getParameters,
  saveTimeseries,
  getTimeseries,
  clearTimeseries
};
