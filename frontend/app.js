const canvas = document.getElementById('seiCanvas');
const ctx = canvas.getContext('2d');
const profileCanvas = document.getElementById('profileCanvas');
const profileCtx = profileCanvas.getContext('2d');
const timeseriesCanvas = document.getElementById('timeseriesCanvas');
const timeseriesCtx = timeseriesCanvas.getContext('2d');

let currentState = {
    simulationTime: 0,
    inorganicThickness: 0.5,
    organicThickness: 0.3,
    inorganicComposition: [],
    organicComposition: [],
    currentDensity: 1.0,
    temperature: 25,
    isSimulating: false
};

let timeseriesData = [];
const MAX_TIMESERIES_POINTS = 100;

const scaleFactor = 25;
const baseY = 250;
const lithiumHeight = 80;

async function fetchState() {
    try {
        const response = await fetch('/api/state');
        currentState = await response.json();
        updateUI();
    } catch (error) {
        console.error('Error fetching state:', error);
    }
}

async function applyParameters() {
    const currentDensity = document.getElementById('currentDensity').value;
    const temperature = document.getElementById('temperature').value;
    
    try {
        await fetch('/api/parameters', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ currentDensity, temperature })
        });
        await fetchState();
    } catch (error) {
        console.error('Error applying parameters:', error);
    }
}

async function startSimulation() {
    try {
        await fetch('/api/simulate/start', { method: 'POST' });
    } catch (error) {
        console.error('Error starting simulation:', error);
    }
}

async function stopSimulation() {
    try {
        await fetch('/api/simulate/stop', { method: 'POST' });
    } catch (error) {
        console.error('Error stopping simulation:', error);
    }
}

async function saveSnapshot() {
    try {
        await fetch('/api/snapshot', { method: 'POST' });
        await loadSnapshots();
    } catch (error) {
        console.error('Error saving snapshot:', error);
    }
}

async function loadSnapshots() {
    try {
        const response = await fetch('/api/snapshots');
        const snapshots = await response.json();
        displaySnapshots(snapshots);
    } catch (error) {
        console.error('Error loading snapshots:', error);
    }
}

function formatComposition(comp) {
    return comp.map(c => `${c.compound}: ${(c.ratio * 100).toFixed(0)}%`).join(', ');
}

function displaySnapshots(snapshots) {
    const list = document.getElementById('snapshotList');
    
    if (snapshots.length === 0) {
        list.innerHTML = '<p class="empty-text">暂无快照</p>';
        return;
    }
    
    list.innerHTML = snapshots.slice(0, 10).map((s, index) => `
        <div class="snapshot-item" data-index="${index}">
            <div class="snapshot-header">
                <span class="snapshot-time">t = ${s.simulation_time.toFixed(1)}s</span>
                <span class="snapshot-params">${s.current_density.toFixed(1)}mA/cm² | ${s.temperature}°C</span>
            </div>
            <div class="snapshot-thickness">
                <span class="inorganic-label">无机层: ${s.inorganic_thickness.toFixed(2)}nm</span>
                <span class="organic-label">有机层: ${s.organic_thickness.toFixed(2)}nm</span>
            </div>
            <div class="snapshot-composition">
                <div class="comp-inorganic">
                    <small>无机: ${formatComposition(s.inorganicComposition || JSON.parse(s.inorganic_composition))}</small>
                </div>
                <div class="comp-organic">
                    <small>有机: ${formatComposition(s.organicComposition || JSON.parse(s.organic_composition))}</small>
                </div>
            </div>
        </div>
    `).join('');
}

function updateUI() {
    document.getElementById('currentValue').textContent = currentState.currentDensity.toFixed(1);
    document.getElementById('tempValue').textContent = currentState.temperature;
    document.getElementById('simTime').textContent = currentState.simulationTime.toFixed(1) + ' s';
    document.getElementById('inorganicThickness').textContent = currentState.inorganicThickness.toFixed(2) + ' nm';
    document.getElementById('organicThickness').textContent = currentState.organicThickness.toFixed(2) + ' nm';
    document.getElementById('totalThickness').textContent = 
        (currentState.inorganicThickness + currentState.organicThickness).toFixed(2) + ' nm';
    
    updateCompositionDisplay('inorganicComp', currentState.inorganicComposition, 'inorganic');
    updateCompositionDisplay('organicComp', currentState.organicComposition, 'organic');
    
    if (currentState.reactionChannels) {
        const channels = currentState.reactionChannels;
        document.getElementById('electroInorganic').textContent = (channels.electrodeposition?.inorganic || 0).toFixed(4);
        document.getElementById('electroOrganic').textContent = (channels.electrodeposition?.organic || 0).toFixed(4);
        document.getElementById('selfInorganic').textContent = (channels.selfDischarge?.inorganic || 0).toFixed(4);
        document.getElementById('selfOrganic').textContent = (channels.selfDischarge?.organic || 0).toFixed(4);
        document.getElementById('decomposeRate').textContent = (channels.decomposition?.organic || 0).toFixed(4);
    }
    
    if (currentState.gasEvolution) {
        document.getElementById('gasCO2').textContent = (currentState.gasEvolution.CO2 || 0).toFixed(3);
        document.getElementById('gasC2H4').textContent = (currentState.gasEvolution.C2H4 || 0).toFixed(3);
        document.getElementById('gasH2').textContent = (currentState.gasEvolution.H2 || 0).toFixed(3);
    }
}

function updateCompositionDisplay(elementId, composition, type) {
    const container = document.getElementById(elementId);
    if (!composition || composition.length === 0) return;
    
    container.innerHTML = composition.map(c => `
        <div class="comp-item">
            <span class="comp-name">${c.compound}</span>
            <div class="comp-bar">
                <div class="comp-bar-fill ${type}" style="width: ${c.ratio * 100}%"></div>
            </div>
            <span class="comp-ratio">${(c.ratio * 100).toFixed(0)}%</span>
        </div>
    `).join('');
}

function drawLithiumMetal() {
    const gradient = ctx.createLinearGradient(0, baseY, 0, baseY + lithiumHeight);
    gradient.addColorStop(0, '#e8e8e8');
    gradient.addColorStop(0.3, '#c0c0c0');
    gradient.addColorStop(0.7, '#a8a8a8');
    gradient.addColorStop(1, '#888888');
    
    ctx.fillStyle = gradient;
    ctx.fillRect(50, baseY, canvas.width - 100, lithiumHeight);
    
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 8; i++) {
        const y = baseY + 10 + i * 10;
        ctx.beginPath();
        ctx.moveTo(50 + Math.random() * 20, y);
        ctx.lineTo(canvas.width - 50 - Math.random() * 20, y + Math.random() * 5 - 2.5);
        ctx.stroke();
    }
    
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 14px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('锂金属 (Li Metal)', canvas.width / 2, baseY + lithiumHeight / 2 + 5);
}

function drawInorganicLayer() {
    const height = currentState.inorganicThickness * scaleFactor;
    const y = baseY - height;
    
    const gradient = ctx.createLinearGradient(0, y, 0, baseY);
    gradient.addColorStop(0, '#ff8a8a');
    gradient.addColorStop(0.5, '#ff6b6b');
    gradient.addColorStop(1, '#ee5a5a');
    
    ctx.fillStyle = gradient;
    ctx.fillRect(50, y, canvas.width - 100, height);
    
    drawLayerTexture(50, y, canvas.width - 100, height, 'inorganic');
    
    ctx.fillStyle = '#fff';
    ctx.font = '12px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('无机内层', canvas.width / 2, y + height / 2 + 4);
}

function drawOrganicLayer() {
    const inorganicHeight = currentState.inorganicThickness * scaleFactor;
    const height = currentState.organicThickness * scaleFactor;
    const y = baseY - inorganicHeight - height;
    
    const gradient = ctx.createLinearGradient(0, y, 0, y + height);
    gradient.addColorStop(0, '#5dd9c9');
    gradient.addColorStop(0.5, '#4ecdc4');
    gradient.addColorStop(1, '#44a08d');
    
    ctx.fillStyle = gradient;
    ctx.fillRect(50, y, canvas.width - 100, height);
    
    drawLayerTexture(50, y, canvas.width - 100, height, 'organic');
    
    ctx.fillStyle = '#fff';
    ctx.font = '12px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('有机外层', canvas.width / 2, y + height / 2 + 4);
}

function drawLayerTexture(x, y, width, height, type) {
    ctx.globalAlpha = 0.15;
    
    const circles = Math.floor(width * height / 3000);
    for (let i = 0; i < circles; i++) {
        const cx = x + Math.random() * width;
        const cy = y + Math.random() * height;
        const r = 2 + Math.random() * 4;
        
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fillStyle = type === 'inorganic' ? '#ffd700' : '#00ffff';
        ctx.fill();
    }
    
    ctx.globalAlpha = 1;
}

function drawElectrolyte() {
    const totalSEIHeight = (currentState.inorganicThickness + currentState.organicThickness) * scaleFactor;
    const electrolyteY = baseY - totalSEIHeight - 120;
    
    const gradient = ctx.createLinearGradient(0, electrolyteY, 0, baseY - totalSEIHeight);
    gradient.addColorStop(0, 'rgba(102, 126, 234, 0.3)');
    gradient.addColorStop(0.5, 'rgba(118, 75, 162, 0.5)');
    gradient.addColorStop(1, 'rgba(102, 126, 234, 0.7)');
    
    ctx.fillStyle = gradient;
    ctx.fillRect(50, electrolyteY, canvas.width - 100, 120 - totalSEIHeight);
    
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    for (let i = 0; i < 15; i++) {
        const px = 60 + Math.random() * (canvas.width - 120);
        const py = electrolyteY + 10 + Math.random() * 100;
        ctx.beginPath();
        ctx.arc(px, py, 2, 0, Math.PI * 2);
        ctx.fill();
    }
    
    ctx.fillStyle = '#ccd6f6';
    ctx.font = '12px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('电解质 (Electrolyte)', canvas.width / 2, electrolyteY + 50);
}

function drawLabels() {
    const totalHeight = (currentState.inorganicThickness + currentState.organicThickness) * scaleFactor;
    
    ctx.fillStyle = '#4facfe';
    ctx.font = 'bold 11px Arial';
    ctx.textAlign = 'left';
    
    const inorganicH = currentState.inorganicThickness * scaleFactor;
    ctx.fillRect(canvas.width - 40, baseY - inorganicH, 6, inorganicH);
    ctx.fillText(currentState.inorganicThickness.toFixed(2) + 'nm', canvas.width - 30, baseY - inorganicH / 2 + 4);
    
    const organicH = currentState.organicThickness * scaleFactor;
    ctx.fillStyle = '#4ecdc4';
    ctx.fillRect(canvas.width - 40, baseY - inorganicH - organicH, 6, organicH);
    ctx.fillText(currentState.organicThickness.toFixed(2) + 'nm', canvas.width - 30, baseY - inorganicH - organicH / 2 + 4);
}

function drawInterface() {
    const time = Date.now() / 1000;
    const glowIntensity = 0.3 + Math.sin(time * 2) * 0.1;
    
    const totalSEIHeight = (currentState.inorganicThickness + currentState.organicThickness) * scaleFactor;
    const interfaceY = baseY - totalSEIHeight;
    
    ctx.shadowColor = '#00f2fe';
    ctx.shadowBlur = 15 * glowIntensity;
    ctx.strokeStyle = `rgba(0, 242, 254, ${glowIntensity})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(50, interfaceY);
    ctx.lineTo(canvas.width - 50, interfaceY);
    ctx.stroke();
    ctx.shadowBlur = 0;
}

function drawParticleAnimation() {
    if (!currentState.isSimulating) return;
    
    const time = Date.now() / 1000;
    const particleCount = Math.floor(currentState.currentDensity * 5);
    
    for (let i = 0; i < particleCount; i++) {
        const progress = ((time * 0.5 + i * 0.3) % 1);
        const x = 100 + (i / particleCount) * (canvas.width - 200);
        const totalSEIHeight = (currentState.inorganicThickness + currentState.organicThickness) * scaleFactor;
        const startY = baseY - totalSEIHeight - 80;
        const endY = baseY - 20;
        const y = startY + (endY - startY) * progress;
        
        ctx.beginPath();
        ctx.arc(x, y, 3 - progress * 2, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 215, 0, ${1 - progress})`;
        ctx.fill();
    }
}

function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    drawElectrolyte();
    drawLithiumMetal();
    drawInorganicLayer();
    drawOrganicLayer();
    drawInterface();
    drawParticleAnimation();
    drawLabels();
}

function drawProfile() {
    profileCtx.clearRect(0, 0, profileCanvas.width, profileCanvas.height);
    
    const padding = 40;
    const width = profileCanvas.width - padding * 2;
    const height = profileCanvas.height - padding;
    
    const totalThickness = currentState.inorganicThickness + currentState.organicThickness;
    const maxThickness = Math.max(totalThickness, 5);
    const scaleX = width / maxThickness;
    
    const inorganicWidth = currentState.inorganicThickness * scaleX;
    const organicWidth = currentState.organicThickness * scaleX;
    
    const liSurfaceX = padding;
    const electrolyteX = padding + inorganicWidth + organicWidth;
    const centerY = profileCanvas.height / 2;
    const profileHeight = 80;
    
    const time = Date.now() / 1000;
    
    drawCompoundProfile('inorganic', liSurfaceX, centerY - profileHeight / 2, inorganicWidth, profileHeight, 1);
    drawCompoundProfile('organic', liSurfaceX + inorganicWidth, centerY - profileHeight / 2, organicWidth, profileHeight, 0.7);
    
    profileCtx.strokeStyle = '#333';
    profileCtx.lineWidth = 2;
    profileCtx.beginPath();
    profileCtx.moveTo(liSurfaceX, centerY - profileHeight / 2 - 10);
    profileCtx.lineTo(liSurfaceX, centerY + profileHeight / 2 + 10);
    profileCtx.stroke();
    
    profileCtx.beginPath();
    profileCtx.moveTo(electrolyteX, centerY - profileHeight / 2 - 10);
    profileCtx.lineTo(electrolyteX, centerY + profileHeight / 2 + 10);
    profileCtx.stroke();
    
    profileCtx.fillStyle = '#666';
    profileCtx.font = '12px Arial';
    profileCtx.textAlign = 'center';
    profileCtx.fillText('Li 表面', liSurfaceX, centerY + profileHeight / 2 + 25);
    profileCtx.fillText('电解质', electrolyteX, centerY + profileHeight / 2 + 25);
    
    drawDiffusionAnimation(liSurfaceX + inorganicWidth, centerY - profileHeight / 2, 0, profileHeight, time);
    
    profileCtx.fillStyle = '#4a90d9';
    profileCtx.font = 'bold 11px Arial';
    profileCtx.textAlign = 'center';
    profileCtx.fillText(`无机层: ${currentState.inorganicThickness.toFixed(2)}nm`, liSurfaceX + inorganicWidth / 2, centerY - profileHeight / 2 - 15);
    profileCtx.fillStyle = '#16a085';
    profileCtx.fillText(`有机层: ${currentState.organicThickness.toFixed(2)}nm`, liSurfaceX + inorganicWidth + organicWidth / 2, centerY - profileHeight / 2 - 15);
    
    document.getElementById('profileTotal').textContent = totalThickness.toFixed(2);
}

function drawCompoundProfile(type, x, y, width, height, alpha) {
    const compounds = type === 'inorganic' 
        ? [{ name: 'Li2CO3', color: '#e74c3c', ratio: 0.5 }, { name: 'LiF', color: '#c0392b', ratio: 0.3 }, { name: 'Li2O', color: '#922b21', ratio: 0.2 }]
        : [{ name: 'ROCO2Li', color: '#1abc9c', ratio: 0.4 }, { name: 'LiOCH3', color: '#16a085', ratio: 0.35 }, { name: 'Polymer', color: '#0e6655', ratio: 0.25 }];
    
    let currentX = x;
    compounds.forEach(c => {
        const cWidth = width * c.ratio;
        const gradient = profileCtx.createLinearGradient(currentX, y, currentX, y + height);
        gradient.addColorStop(0, c.color);
        gradient.addColorStop(0.5, c.color + 'dd');
        gradient.addColorStop(1, c.color + '99');
        
        profileCtx.fillStyle = gradient;
        profileCtx.globalAlpha = alpha;
        profileCtx.fillRect(currentX, y, cWidth, height);
        profileCtx.globalAlpha = 1;
        
        currentX += cWidth;
    });
}

function drawDiffusionAnimation(x, y, width, height, time) {
    if (Math.abs(currentState.inorganicThickness - currentState.organicThickness) < 0.1) return;
    
    profileCtx.globalAlpha = 0.4 + Math.sin(time * 3) * 0.2;
    
    for (let i = 0; i < 5; i++) {
        const progress = ((time * 0.8 + i * 0.2) % 1);
        const px = x - 3 + progress * 6;
        const py = y + 10 + (i / 5) * (height - 20);
        
        profileCtx.beginPath();
        profileCtx.arc(px, py, 2, 0, Math.PI * 2);
        profileCtx.fillStyle = progress < 0.5 ? '#e74c3c' : '#1abc9c';
        profileCtx.fill();
    }
    
    profileCtx.globalAlpha = 1;
}

function drawTimeseriesChart() {
    timeseriesCtx.clearRect(0, 0, timeseriesCanvas.width, timeseriesCanvas.height);
    
    if (timeseriesData.length < 2) {
        timeseriesCtx.fillStyle = '#999';
        timeseriesCtx.font = '12px Arial';
        timeseriesCtx.textAlign = 'center';
        timeseriesCtx.fillText('开始模拟以显示时间序列', timeseriesCanvas.width / 2, timeseriesCanvas.height / 2);
        return;
    }
    
    const padding = { top: 10, right: 10, bottom: 25, left: 40 };
    const width = timeseriesCanvas.width - padding.left - padding.right;
    const height = timeseriesCanvas.height - padding.top - padding.bottom;
    
    let maxThickness = 0;
    timeseriesData.forEach(d => {
        maxThickness = Math.max(maxThickness, d.inorganic + d.organic);
    });
    maxThickness = Math.max(maxThickness * 1.2, 1);
    
    timeseriesData.forEach((d, i) => {
        const x = padding.left + (i / (timeseriesData.length - 1)) * width;
        
        const inorganicY = padding.top + height - (d.inorganic / maxThickness) * height;
        const organicY = padding.top + height - ((d.inorganic + d.organic) / maxThickness) * height;
        
        if (i > 0) {
            const prevD = timeseriesData[i - 1];
            const prevX = padding.left + ((i - 1) / (timeseriesData.length - 1)) * width;
            const prevInorganicY = padding.top + height - (prevD.inorganic / maxThickness) * height;
            const prevOrganicY = padding.top + height - ((prevD.inorganic + prevD.organic) / maxThickness) * height;
            
            timeseriesCtx.strokeStyle = '#e74c3c';
            timeseriesCtx.lineWidth = 2;
            timeseriesCtx.beginPath();
            timeseriesCtx.moveTo(prevX, prevInorganicY);
            timeseriesCtx.lineTo(x, inorganicY);
            timeseriesCtx.stroke();
            
            timeseriesCtx.strokeStyle = '#1abc9c';
            timeseriesCtx.beginPath();
            timeseriesCtx.moveTo(prevX, prevOrganicY);
            timeseriesCtx.lineTo(x, organicY);
            timeseriesCtx.stroke();
        }
    });
    
    timeseriesCtx.strokeStyle = '#ddd';
    timeseriesCtx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
        const y = padding.top + (i / 4) * height;
        timeseriesCtx.beginPath();
        timeseriesCtx.moveTo(padding.left, y);
        timeseriesCtx.lineTo(padding.left + width, y);
        timeseriesCtx.stroke();
        
        timeseriesCtx.fillStyle = '#888';
        timeseriesCtx.font = '10px Arial';
        timeseriesCtx.textAlign = 'right';
        const value = maxThickness * (1 - i / 4);
        timeseriesCtx.fillText(value.toFixed(1), padding.left - 5, y + 3);
    }
}

async function fetchTimeseries() {
    try {
        const response = await fetch('/api/timeseries?limit=' + MAX_TIMESERIES_POINTS);
        const data = await response.json();
        timeseriesData = data.map(d => ({
            time: d.simulation_time,
            inorganic: d.inorganic_thickness,
            organic: d.organic_thickness
        }));
    } catch (error) {
        console.error('Error fetching timeseries:', error);
    }
}

function animate() {
    draw();
    drawProfile();
    drawTimeseriesChart();
    requestAnimationFrame(animate);
}

async function gameLoop() {
    if (currentState.isSimulating) {
        await fetchState();
        await fetchTimeseries();
    }
    setTimeout(gameLoop, 100);
}

async function resetSimulation() {
    try {
        await fetch('/api/simulate/reset', { method: 'POST' });
        await fetchState();
        timeseriesData = [];
    } catch (error) {
        console.error('Error resetting simulation:', error);
    }
}

document.getElementById('currentDensity').addEventListener('input', (e) => {
    document.getElementById('currentValue').textContent = parseFloat(e.target.value).toFixed(1);
});

document.getElementById('temperature').addEventListener('input', (e) => {
    document.getElementById('tempValue').textContent = e.target.value;
});

document.getElementById('applyParams').addEventListener('click', applyParameters);
document.getElementById('startBtn').addEventListener('click', startSimulation);
document.getElementById('stopBtn').addEventListener('click', stopSimulation);
document.getElementById('resetBtn').addEventListener('click', resetSimulation);
document.getElementById('snapshotBtn').addEventListener('click', saveSnapshot);

async function init() {
    await fetchState();
    await loadSnapshots();
    animate();
    gameLoop();
}

init();
