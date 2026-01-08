// ========================================
// SMART TRAFFIC CONTROL SYSTEM
// Machine Learning-Based Adaptive Signal Controller
// WITH PYTHON BACKEND INTEGRATION
// ========================================

// API Configuration
const API_BASE_URL = window.API_BASE_URL || 'http://localhost:5000/api';
const USE_ML_BACKEND = true;  // Toggle to use Python ML backend

// ========================================
// SYSTEM STATE & CONFIGURATION
// ========================================

let simulationRunning = false;
let simulationPaused = false;
let simulationInterval = null;
let tickCounter = 0;
let cycleCounter = 0;

const DIRECTIONS = ['north', 'south', 'east', 'west'];

const SIGNAL_STATES = {
    RED: 'red',
    YELLOW: 'yellow',
    GREEN: 'green'
};

// ========================================
// TRAFFIC DATA STRUCTURES
// ========================================

const trafficData = {
    north: {
        sensorReading: 0,           // Current sensor detection count
        queueLength: 0,              // Vehicles waiting at signal
        vehiclesPassed: 0,           // Total vehicles that crossed
        totalWaitTime: 0,            // Cumulative wait time (for avg calculation)
        waitingVehicles: [],         // Array tracking individual vehicle wait times
        demandHistory: [],           // Historical sensor readings (last 10 ticks)
        priorityScore: 0,            // ML-calculated priority score
        greenTimeAllocated: 0,       // Total green time received
        lastServiceTime: 0           // Last tick when this direction was green
    },
    south: {
        sensorReading: 0,
        queueLength: 0,
        vehiclesPassed: 0,
        totalWaitTime: 0,
        waitingVehicles: [],
        demandHistory: [],
        priorityScore: 0,
        greenTimeAllocated: 0,
        lastServiceTime: 0
    },
    east: {
        sensorReading: 0,
        queueLength: 0,
        vehiclesPassed: 0,
        totalWaitTime: 0,
        waitingVehicles: [],
        demandHistory: [],
        priorityScore: 0,
        greenTimeAllocated: 0,
        lastServiceTime: 0
    },
    west: {
        sensorReading: 0,
        queueLength: 0,
        vehiclesPassed: 0,
        totalWaitTime: 0,
        waitingVehicles: [],
        demandHistory: [],
        priorityScore: 0,
        greenTimeAllocated: 0,
        lastServiceTime: 0
    }
};

// Current signal state for each direction
let currentSignalStates = {
    north: SIGNAL_STATES.RED,
    south: SIGNAL_STATES.RED,
    east: SIGNAL_STATES.RED,
    west: SIGNAL_STATES.RED
};

// ========================================
// ML CONTROLLER CONFIGURATION
// ========================================

const mlController = {
    currentActiveDirection: null,
    greenTimeRemaining: 0,
    yellowTimeRemaining: 0,
    
    // Configuration parameters
    minGreenTime: 3,              // Minimum green duration (ticks)
    maxGreenTime: 10,             // Maximum green duration (ticks)
    extensionThreshold: 5,        // Queue size threshold for green extension
    
    // ML Weight factors for priority calculation
    demandWeight: 0.5,            // Weight for current queue demand
    predictionWeight: 0.2,        // Weight for predicted future demand
    fairnessWeight: 0.3,          // Weight for fairness (time since last service)
    
    lastDecisionReason: ''        // Explanation of last decision
};

// Vehicle animation tracking
let vehicles = {
    north: [],
    south: [],
    east: [],
    west: []
};

let vehicleIdCounter = 0;

// ========================================
// MODULE 1: SENSOR DATA SIMULATION
// ========================================

/**
 * Simulates sensor readings for vehicle detection
 * Generates random vehicle arrivals with weighted probability
 * to create realistic traffic patterns
 */
function simulateSensorReadings() {
    DIRECTIONS.forEach(direction => {
        // Generate sensor reading: 0-3 vehicles per tick
        // Weighted probability for realistic flow
        const baseRate = Math.random();
        let newVehicles = 0;
        
        if (baseRate < 0.3) {
            newVehicles = 0;      // 30% chance (no vehicles)
        } else if (baseRate < 0.7) {
            newVehicles = 1;      // 40% chance
        } else if (baseRate < 0.9) {
            newVehicles = 2;      // 20% chance
        } else {
            newVehicles = 3;      // 10% chance
        }

        // Update sensor reading
        trafficData[direction].sensorReading = newVehicles;
        
        // Add to queue (vehicles accumulate when signal is red or yellow)
        if (currentSignalStates[direction] !== SIGNAL_STATES.GREEN) {
            trafficData[direction].queueLength += newVehicles;
            
            // Track individual vehicles for wait time calculation
            for (let i = 0; i < newVehicles; i++) {
                trafficData[direction].waitingVehicles.push({
                    arrivalTick: tickCounter,
                    waitTime: 0
                });
            }
            
            // Spawn visual vehicle representations only when queuing
            spawnVehicles(direction, newVehicles);
        }

        // Store demand history for ML prediction (maintain last 10 readings)
        trafficData[direction].demandHistory.push(newVehicles);
        if (trafficData[direction].demandHistory.length > 10) {
            trafficData[direction].demandHistory.shift();
        }
    });
}

// ========================================
// MODULE 2: ML-BASED ADAPTIVE CONTROL ALGORITHM
// ========================================

/**
 * CORE ML DECISION ENGINE
 * 
 * Enhanced to use Python Flask backend with scikit-learn Random Forest
 * Falls back to client-side logic if backend unavailable
 */
async function mlAdaptiveController() {
    if (USE_ML_BACKEND) {
        return await mlAdaptiveControllerWithAPI();
    } else {
        return mlAdaptiveControllerClientSide();
    }
}

/**
 * ML Controller using Python Backend API
 */
async function mlAdaptiveControllerWithAPI() {
    try {
        // Prepare data for all directions
        const directionsData = {};
        
        DIRECTIONS.forEach(direction => {
            const data = trafficData[direction];
            const avgDemand = data.demandHistory.length > 0
                ? data.demandHistory.reduce((a, b) => a + b, 0) / data.demandHistory.length
                : 0;
            
            const avgWait = data.vehiclesPassed > 0 
                ? data.totalWaitTime / data.vehiclesPassed
                : 0;
            
            const timeSinceService = tickCounter - data.lastServiceTime;
            
            directionsData[direction] = {
                queue: data.queueLength,
                wait: avgWait,
                demand: avgDemand,
                service: timeSinceService
            };
        });
        
        // Call Python ML API
        const response = await fetch(`${API_BASE_URL}/predict-all`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ directions: directionsData })
        });
        
        if (!response.ok) {
            throw new Error('API request failed');
        }
        
        const result = await response.json();
        
        // Update priority scores from ML model
        DIRECTIONS.forEach(direction => {
            if (result.results[direction]) {
                trafficData[direction].priorityScore = result.results[direction].priority;
            }
        });
        
        const selectedDirection = result.selected_direction;
        const greenTime = result.selected_green_time;
        const queueSize = trafficData[selectedDirection].queueLength;
        
        const reasonText = `🤖 ML Model (Random Forest) Selected: ${selectedDirection.toUpperCase()} | ` +
                          `Priority: ${result.selected_priority.toFixed(2)} | ` +
                          `Confidence: ${(result.results[selectedDirection].confidence * 100).toFixed(1)}% | ` +
                          `Green Time: ${greenTime} ticks | ` +
                          `Queue: ${queueSize} vehicles | ` +
                          `Source: Python scikit-learn Backend`;
        
        return {
            direction: selectedDirection,
            greenTime: greenTime,
            reason: reasonText
        };
        
    } catch (error) {
        console.warn('ML Backend unavailable, falling back to client-side:', error.message);
        return mlAdaptiveControllerClientSide();
    }
}

/**
 * Client-side ML controller (fallback)
 */
function mlAdaptiveControllerClientSide() {
    // STEP 1: Calculate priority scores for all directions
    DIRECTIONS.forEach(direction => {
        const data = trafficData[direction];
        
        // Factor 1: Current demand (normalized queue length)
        // Normalization: queue/10 capped at 1.0
        const demandScore = Math.min(data.queueLength / 10, 1.0);
        
        // Factor 2: Predicted future demand
        // Uses moving average of recent sensor readings
        const avgRecentDemand = data.demandHistory.length > 0
            ? data.demandHistory.reduce((a, b) => a + b, 0) / data.demandHistory.length
            : 0;
        const predictionScore = Math.min(avgRecentDemand / 3, 1.0);
        
        // Factor 3: Fairness score
        // Based on time elapsed since last green signal
        const ticksSinceService = tickCounter - data.lastServiceTime;
        const fairnessScore = Math.min(ticksSinceService / 20, 1.0);
        
        // Calculate weighted priority score using ML weights
        data.priorityScore = 
            (mlController.demandWeight * demandScore) +
            (mlController.predictionWeight * predictionScore) +
            (mlController.fairnessWeight * fairnessScore);
    });

    // STEP 2: Select direction with highest priority
    let maxPriority = -1;
    let selectedDirection = null;
    
    DIRECTIONS.forEach(direction => {
        if (trafficData[direction].priorityScore > maxPriority) {
            maxPriority = trafficData[direction].priorityScore;
            selectedDirection = direction;
        }
    });

    // STEP 3: Calculate adaptive green time duration
    if (selectedDirection) {
        const queueSize = trafficData[selectedDirection].queueLength;
        const avgDemand = trafficData[selectedDirection].demandHistory.length > 0
            ? trafficData[selectedDirection].demandHistory.reduce((a, b) => a + b, 0) / 
              trafficData[selectedDirection].demandHistory.length
            : 0;

        // Start with minimum green time
        let greenTime = mlController.minGreenTime;
        
        // ADAPTIVE EXTENSION LOGIC
        // Extension 1: Based on queue congestion
        if (queueSize > mlController.extensionThreshold) {
            const extension = Math.min(
                Math.floor(queueSize / 2),
                mlController.maxGreenTime - mlController.minGreenTime
            );
            greenTime += extension;
        }

        // Extension 2: Based on predicted incoming traffic
        if (avgDemand > 2) {
            greenTime += 1;
        }

        // Cap at maximum green time
        greenTime = Math.min(greenTime, mlController.maxGreenTime);

        // STEP 4: Generate decision explanation
        let reasonText = '';
        if (queueSize > mlController.extensionThreshold) {
            reasonText = `High congestion detected (${queueSize} vehicles queued). Extended green phase to ${greenTime} ticks.`;
        } else if (avgDemand > 2) {
            reasonText = `Predicted high incoming traffic (avg: ${avgDemand.toFixed(1)} vehicles/tick). Extended green phase.`;
        } else {
            reasonText = `Normal priority-based allocation. Queue: ${queueSize}, Priority: ${maxPriority.toFixed(2)}.`;
        }

        const fullReason = `🎯 Selected: ${selectedDirection.toUpperCase()} | Green Time: ${greenTime} ticks | ${reasonText}`;
        
        mlController.lastDecisionReason = fullReason;

        return {
            direction: selectedDirection,
            greenTime: greenTime,
            reason: fullReason
        };
    }

    return null;
}

// ========================================
// MODULE 3: MASTER SIGNAL CONTROLLER
// ========================================

/**
 * MASTER SIGNAL STATE MACHINE
 * 
 * Manages signal transitions with strict one-green-at-a-time enforcement
 * Now supports async ML API calls
 */
async function updateTrafficSignals() {
    // PHASE 1: Yellow transition phase
    if (mlController.yellowTimeRemaining > 0) {
        mlController.yellowTimeRemaining--;
        
        if (mlController.yellowTimeRemaining === 0) {
            // Yellow complete → Red
            setSignalState(mlController.currentActiveDirection, SIGNAL_STATES.RED);
            mlController.currentActiveDirection = null;
            
            // Safety: Ensure all signals are red before next cycle
            ensureAllSignalsRed();
        }
        return;
    }

    // PHASE 2: Green phase
    if (mlController.greenTimeRemaining > 0) {
        mlController.greenTimeRemaining--;
        
        // Process vehicles passing through intersection
        processVehiclesAtGreen(mlController.currentActiveDirection);
        
        if (mlController.greenTimeRemaining === 0) {
            // Green complete → Yellow
            setSignalState(mlController.currentActiveDirection, SIGNAL_STATES.YELLOW);
            mlController.yellowTimeRemaining = 2; // Yellow lasts 2 ticks
            cycleCounter++;
        }
        return;
    }

    // PHASE 3: No active phase → Request ML decision
    ensureAllSignalsRed();
    
    const decision = await mlAdaptiveController();  // Now async for API calls
    
    if (decision && decision.direction) {
        // Activate green for selected direction ONLY
        mlController.currentActiveDirection = decision.direction;
        mlController.greenTimeRemaining = decision.greenTime;
        
        // Force all others to red, then set selected to green
        DIRECTIONS.forEach(dir => {
            if (dir !== decision.direction) {
                setSignalState(dir, SIGNAL_STATES.RED);
            }
        });
        setSignalState(decision.direction, SIGNAL_STATES.GREEN);
        
        // Update traffic data
        trafficData[decision.direction].greenTimeAllocated += decision.greenTime;
        trafficData[decision.direction].lastServiceTime = tickCounter;
        
        // Update UI
        updateMLDecisionDisplay(decision.reason);
    }
}

/**
 * Safety function: Ensures all four signals are red
 * Prevents multiple green signals simultaneously
 */
function ensureAllSignalsRed() {
    DIRECTIONS.forEach(direction => {
        if (currentSignalStates[direction] !== SIGNAL_STATES.RED) {
            setSignalState(direction, SIGNAL_STATES.RED);
            currentSignalStates[direction] = SIGNAL_STATES.RED;
        }
    });
}

/**
 * Sets signal light state for a specific direction
 * Updates both internal state and visual representation
 */
function setSignalState(direction, state) {
    if (!DIRECTIONS.includes(direction)) {
        console.error(`Invalid direction: ${direction}`);
        return;
    }
    
    currentSignalStates[direction] = state;
    
    const signalElement = document.getElementById(`signal-${direction}`);
    if (!signalElement) {
        console.error(`Signal element not found: ${direction}`);
        return;
    }
    
    const lights = signalElement.querySelectorAll('.signal-light');
    
    if (lights.length !== 3) {
        console.error(`Signal ${direction} missing lights`);
        return;
    }
    
    // Clear all lights
    lights.forEach(light => {
        light.classList.remove('red', 'yellow', 'green');
    });
    
    // Activate appropriate light
    if (state === SIGNAL_STATES.RED) {
        lights[0].classList.add('red');
    } else if (state === SIGNAL_STATES.YELLOW) {
        lights[1].classList.add('yellow');
    } else if (state === SIGNAL_STATES.GREEN) {
        lights[2].classList.add('green');
    }
}

/**
 * Process vehicles passing through during green signal
 * 
 * - Removes vehicles from queue
 * - Calculates wait times
 * - Updates pass counters
 * - Removes visual vehicles
 */
function processVehiclesAtGreen(direction) {
    const data = trafficData[direction];
    
    if (data.queueLength > 0) {
        // 2 vehicles can pass per tick during green
        const vehiclesToPass = Math.min(2, data.queueLength);
        
        data.queueLength -= vehiclesToPass;
        data.vehiclesPassed += vehiclesToPass;
        
        // Calculate and record wait times
        for (let i = 0; i < vehiclesToPass; i++) {
            if (data.waitingVehicles.length > 0) {
                const vehicle = data.waitingVehicles.shift();
                const waitTime = tickCounter - vehicle.arrivalTick;
                data.totalWaitTime += waitTime;
            }
        }
        
        // Remove visual vehicles
        removePassedVehicles(direction, vehiclesToPass);
    }
}

// ========================================
// MODULE 4: VEHICLE ANIMATION
// ========================================

/**
 * Spawns visual vehicle elements
 */
function spawnVehicles(direction, count) {
    const intersection = document.getElementById('intersection');
    
    if (!intersection) {
        console.error('Intersection element not found!');
        return;
    }
    
    console.log(`Spawning ${count} vehicles for ${direction}`);
    
    for (let i = 0; i < count; i++) {
        const vehicle = document.createElement('div');
        vehicle.className = `vehicle vehicle-${direction}`;
        vehicle.dataset.id = vehicleIdCounter++;
        vehicle.dataset.direction = direction;
        
        // Create position label
        const label = document.createElement('div');
        label.className = 'vehicle-label';
        vehicle.appendChild(label);
        
        // Use current queue count for positioning (capped at 3 for visibility)
        const currentQueueSize = Math.min(vehicles[direction].length, 3);
        setVehicleInitialPosition(vehicle, direction, currentQueueSize);
        
        // Update label with position
        updateVehicleLabel(vehicle);
        
        intersection.appendChild(vehicle);
        vehicles[direction].push(vehicle);
        
        console.log(`Vehicle created: ${vehicle.className}, position: top=${vehicle.style.top}, left=${vehicle.style.left}`);
    }
}

/**
 * Sets initial spawn position for vehicles with proper queue spacing
 */
function setVehicleInitialPosition(vehicle, direction, queuePosition) {
    // All vehicles spawn at the exact edge position - no queue offset
    // They will naturally queue as they move and stop at the stop line
    
    switch(direction) {
        case 'north':
            vehicle.style.left = '405px';  // Fixed X=405
            vehicle.style.top = '0px';     // Spawn at Y=0
            break;
        case 'south':
            vehicle.style.left = '500px';  // Fixed X=500
            vehicle.style.top = '820px';   // Spawn at Y=820
            break;
        case 'east':
            vehicle.style.left = '820px';  // Spawn at X=820
            vehicle.style.top = '405px';   // Fixed Y=405
            break;
        case 'west':
            vehicle.style.left = '0px';    // Spawn at X=0
            vehicle.style.top = '500px';   // Fixed Y=500
            break;
    }
}

/**
 * Updates vehicle position label
 */
function updateVehicleLabel(vehicle) {
    const label = vehicle.querySelector('.vehicle-label');
    if (label) {
        const x = parseInt(vehicle.style.left) || 0;
        const y = parseInt(vehicle.style.top) || 0;
        label.textContent = `(${x}, ${y})`;
    }
}

/**
 * Animates all vehicles
 */
function animateVehicles() {
    DIRECTIONS.forEach(direction => {
        vehicles[direction].forEach(vehicle => {
            moveVehicle(vehicle, direction);
            updateVehicleLabel(vehicle);
        });
    });
}

/**
 * Moves individual vehicle based on signal state
 */
function moveVehicle(vehicle, direction) {
    const currentState = currentSignalStates[direction];
    const speed = currentState === SIGNAL_STATES.GREEN ? 3 : 0;
    
    let currentPos;
    
    // Stop positions:
    // North: stop at Y=310
    // South: stop at Y=520
    // East: stop at X=520
    // West: stop at X=310
    
    switch(direction) {
        case 'north':
            currentPos = parseInt(vehicle.style.top);
            if (currentState === SIGNAL_STATES.GREEN || currentPos < 310) {
                vehicle.style.top = `${currentPos + speed}px`;
            }
            break;
        case 'south':
            currentPos = parseInt(vehicle.style.top);
            if (currentState === SIGNAL_STATES.GREEN || currentPos > 520) {
                vehicle.style.top = `${currentPos - speed}px`;
            }
            break;
        case 'east':
            currentPos = parseInt(vehicle.style.left);
            if (currentState === SIGNAL_STATES.GREEN || currentPos > 520) {
                vehicle.style.left = `${currentPos - speed}px`;
            }
            break;
        case 'west':
            currentPos = parseInt(vehicle.style.left);
            if (currentState === SIGNAL_STATES.GREEN || currentPos < 310) {
                vehicle.style.left = `${currentPos + speed}px`;
            }
            break;
    }
    
    // Remove vehicle if it passed through intersection
    if (hasVehiclePassedIntersection(vehicle, direction)) {
        vehicle.remove();
        const index = vehicles[direction].indexOf(vehicle);
        if (index > -1) {
            vehicles[direction].splice(index, 1);
        }
    }
}

/**
 * Checks if vehicle has passed through intersection
 */
function hasVehiclePassedIntersection(vehicle, direction) {
    const pos = (direction === 'north' || direction === 'south') 
        ? parseInt(vehicle.style.top)
        : parseInt(vehicle.style.left);
    
    // Vehicles disappear after fully passing through the intersection
    let shouldDisappear = false;
    switch(direction) {
        case 'north': 
            shouldDisappear = pos >= 900;  // Exit at bottom edge
            if (shouldDisappear) {
                console.log(`🚗 NORTH car disappearing at Y=${pos} (passed through intersection)`);
            }
            return shouldDisappear;
        case 'south': 
            shouldDisappear = pos <= 0;  // Exit at top edge
            if (shouldDisappear) {
                console.log(`🚗 SOUTH car disappearing at Y=${pos} (passed through intersection)`);
            }
            return shouldDisappear;
        case 'east': 
            shouldDisappear = pos <= 0;  // Exit at left edge
            if (shouldDisappear) {
                console.log(`🚗 EAST car disappearing at X=${pos} (passed through intersection)`);
            }
            return shouldDisappear;
        case 'west': 
            shouldDisappear = pos >= 900;  // Exit at right edge
            if (shouldDisappear) {
                console.log(`🚗 WEST car disappearing at X=${pos} (passed through intersection)`);
            }
            return shouldDisappear;
    }
    return false;
}

/**
 * Removes vehicles that have passed through
 */
function removePassedVehicles(direction, count) {
    for (let i = 0; i < count && vehicles[direction].length > 0; i++) {
        const vehicle = vehicles[direction][0];
        if (vehicle && vehicle.parentNode) {
            vehicle.remove();
        }
        vehicles[direction].shift();
    }
}

// ========================================
// MODULE 5: METRICS & UI UPDATE
// ========================================

/**
 * Updates all performance metrics displays
 */
function updateMetricsDisplay() {
    let totalPassed = 0;
    let totalQueue = 0;
    
    // Update per-direction metrics
    DIRECTIONS.forEach(direction => {
        const data = trafficData[direction];
        
        document.getElementById(`${direction}-sensor`).textContent = data.sensorReading;
        document.getElementById(`${direction}-queue`).textContent = data.queueLength;
        document.getElementById(`${direction}-passed`).textContent = data.vehiclesPassed;
        document.getElementById(`${direction}-priority`).textContent = data.priorityScore.toFixed(2);
        
        // Calculate average wait time
        const avgWait = data.vehiclesPassed > 0 
            ? (data.totalWaitTime / data.vehiclesPassed).toFixed(1)
            : 0;
        document.getElementById(`${direction}-wait`).textContent = `${avgWait}s`;
        
        totalPassed += data.vehiclesPassed;
        totalQueue += data.queueLength;
    });
    
    // Update system-wide metrics
    document.getElementById('tickDisplay').textContent = tickCounter;
    document.getElementById('cycleCount').textContent = cycleCounter;
    document.getElementById('totalPassed').textContent = totalPassed;
    document.getElementById('avgQueue').textContent = (totalQueue / 4).toFixed(1);
    
    // Calculate system efficiency
    const totalWait = DIRECTIONS.reduce((sum, dir) => 
        sum + trafficData[dir].totalWaitTime, 0);
    const efficiency = totalPassed > 0 
        ? Math.max(0, 100 - (totalWait / totalPassed * 2)).toFixed(0)
        : 100;
    document.getElementById('efficiency').textContent = `${efficiency}%`;
    
    // Update active direction
    const activeDir = mlController.currentActiveDirection 
        ? mlController.currentActiveDirection.toUpperCase()
        : 'NONE';
    document.getElementById('activeDirection').textContent = activeDir;
    
    // Calculate fairness index (coefficient of variation)
    const greenTimes = DIRECTIONS.map(dir => trafficData[dir].greenTimeAllocated);
    const avgGreenTime = greenTimes.reduce((a, b) => a + b, 0) / 4;
    const variance = greenTimes.reduce((sum, time) => 
        sum + Math.pow(time - avgGreenTime, 2), 0) / 4;
    const stdDev = Math.sqrt(variance);
    const fairness = avgGreenTime > 0 
        ? Math.max(0, 1 - (stdDev / avgGreenTime)).toFixed(2)
        : 1.00;
    document.getElementById('fairnessIndex').textContent = fairness;
}

/**
 * Updates ML decision display
 */
function updateMLDecisionDisplay(reason) {
    document.getElementById('mlDecision').textContent = reason;
}

/**
 * Updates waiting vehicle times
 */
function updateWaitingTimes() {
    DIRECTIONS.forEach(direction => {
        trafficData[direction].waitingVehicles.forEach(vehicle => {
            vehicle.waitTime = tickCounter - vehicle.arrivalTick;
        });
    });
}

// ========================================
// MODULE 6: SIMULATION CONTROL
// ========================================

/**
 * Main simulation tick - executes every 200ms
 * Now supports async operations for ML API calls
 */
async function simulationTick() {
    if (!simulationPaused) {
        tickCounter++;
        
        // 1. Simulate sensor readings and spawn vehicles
        simulateSensorReadings();
        
        // 2. Update traffic signals using ML controller (async for API)
        await updateTrafficSignals();
        
        // 3. Animate vehicles
        animateVehicles();
        
        // 4. Update all metrics displays
        updateMetricsDisplay();
    }
}

/**
 * Starts the simulation
 */
function startSimulation() {
    if (!simulationRunning) {
        simulationRunning = true;
        simulationPaused = false;
        
        // Initialize all signals to red
        DIRECTIONS.forEach(dir => {
            setSignalState(dir, SIGNAL_STATES.RED);
        });
        
        // Start simulation loop (200ms interval)
        simulationInterval = setInterval(simulationTick, 200);
        
        updateControlButtons();
        updateStatusIndicator('running');
    }
}

/**
 * Toggles pause/resume
 */
function togglePause() {
    if (simulationRunning) {
        simulationPaused = !simulationPaused;
        updateControlButtons();
        updateStatusIndicator(simulationPaused ? 'paused' : 'running');
    }
}

/**
 * Resets entire system to initial state
 */
function resetSimulation() {
    // Stop simulation
    if (simulationInterval) {
        clearInterval(simulationInterval);
    }
    
    simulationRunning = false;
    simulationPaused = false;
    tickCounter = 0;
    cycleCounter = 0;
    
    // Reset all traffic data for all four directions
    DIRECTIONS.forEach(direction => {
        trafficData[direction] = {
            sensorReading: 0,
            queueLength: 0,
            vehiclesPassed: 0,
            totalWaitTime: 0,
            waitingVehicles: [],
            demandHistory: [],
            priorityScore: 0,
            greenTimeAllocated: 0,
            lastServiceTime: 0
        };
        
        currentSignalStates[direction] = SIGNAL_STATES.RED;
        setSignalState(direction, SIGNAL_STATES.RED);
        
        // Remove all vehicles
        vehicles[direction].forEach(v => {
            if (v && v.parentNode) {
                v.remove();
            }
        });
        vehicles[direction] = [];
    });
    
    // Reset ML controller
    mlController.currentActiveDirection = null;
    mlController.greenTimeRemaining = 0;
    mlController.yellowTimeRemaining = 0;
    mlController.lastDecisionReason = '';
    
    // Update UI
    updateMetricsDisplay();
    document.getElementById('mlDecision').textContent = 
        'System reset. Start simulation to begin adaptive traffic control...';
    updateControlButtons();
    updateStatusIndicator('stopped');
}

/**
 * Updates control button states
 */
function updateControlButtons() {
    const startBtn = document.getElementById('startBtn');
    const pauseBtn = document.getElementById('pauseBtn');
    
    startBtn.disabled = simulationRunning;
    pauseBtn.disabled = !simulationRunning;
    
    pauseBtn.textContent = simulationPaused ? '▶ Resume' : '⏸ Pause';
}

/**
 * Updates status indicator
 */
function updateStatusIndicator(status) {
    const indicator = document.getElementById('statusIndicator');
    const statusText = document.getElementById('statusText');
    
    indicator.className = 'status-indicator';
    
    if (status === 'running') {
        indicator.classList.add('status-running');
        statusText.textContent = 'SYSTEM RUNNING';
    } else if (status === 'paused') {
        indicator.classList.add('status-paused');
        statusText.textContent = 'SYSTEM PAUSED';
    } else {
        indicator.classList.add('status-stopped');
        statusText.textContent = 'SYSTEM STOPPED';
    }
}

// ========================================
// EVENT LISTENERS & INITIALIZATION
// ========================================

// Wait for DOM to be fully loaded before attaching event listeners
document.addEventListener('DOMContentLoaded', function() {
    // Attach event listeners
    document.getElementById('startBtn').addEventListener('click', startSimulation);
    document.getElementById('pauseBtn').addEventListener('click', togglePause);
    document.getElementById('resetBtn').addEventListener('click', resetSimulation);

    // Mouse coordinate tracker
    const intersection = document.getElementById('intersection');
    const mouseCoords = document.getElementById('mouseCoords');
    
    intersection.addEventListener('mousemove', function(e) {
        const rect = intersection.getBoundingClientRect();
        const x = Math.round(e.clientX - rect.left);
        const y = Math.round(e.clientY - rect.top);
        mouseCoords.textContent = `X: ${x}px, Y: ${y}px | Center: (450, 450)`;
    });
    
    intersection.addEventListener('mouseleave', function() {
        mouseCoords.textContent = 'Move mouse over intersection';
    });

    // Initialize all signals to red on page load
    DIRECTIONS.forEach(dir => {
        setSignalState(dir, SIGNAL_STATES.RED);
    });

    console.log('🚦 Smart Traffic Control System initialized');
    console.log('📊 ML-Based Adaptive Signal Management ready');
    console.log('▶ Click "Start Simulation" to begin');
});
