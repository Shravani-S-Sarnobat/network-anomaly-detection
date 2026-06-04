let monitoring = false;
let monitoringInterval;
let chart;
let chartType = 'line';
let maxDataPoints = 10;
let anomalyHistory = [];
let maxAnomalyScore = 0;

const API_BASE_URL = window.location.origin + '/api';

// Initialize the dashboard when the page loads
document.addEventListener('DOMContentLoaded', function() {
    // Initialize the chart
    initChart();

    // Start with monitoring off, but don't toggle it automatically
    updateMonitoringUI();
});

// Initialize Chart
function initChart() {
    const ctx = document.getElementById('trafficChart').getContext('2d');
    chart = new Chart(ctx, {
        type: chartType,
        data: {
            labels: [],
            datasets: [
                {
                    label: 'Network Traffic (Mbps)',
                    data: [],
                    borderColor: '#1a237e',
                    backgroundColor: 'rgba(26, 35, 126, 0.2)',
                    fill: true,
                    tension: 0.4
                },
                {
                    label: 'Anomaly Score',
                    data: [],
                    borderColor: '#f44336',
                    backgroundColor: 'rgba(244, 67, 54, 0.1)',
                    fill: true,
                    tension: 0.4,
                    borderDash: [5, 5],
                    hidden: false
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: {
                mode: 'index',
                intersect: false,
            },
            plugins: {
                legend: {
                    position: 'top',
                    labels: {
                        usePointStyle: true,
                        boxWidth: 10
                    }
                },
                tooltip: {
                    backgroundColor: 'rgba(26, 35, 126, 0.8)',
                    titleFont: {
                        size: 14
                    },
                    bodyFont: {
                        size: 13
                    },
                    padding: 10,
                    cornerRadius: 8
                }
            },
            scales: {
                x: {
                    title: {
                        display: true,
                        text: 'Time',
                        font: {
                            weight: 'bold'
                        }
                    },
                    grid: {
                        display: false
                    }
                },
                y: {
                    beginAtZero: true,
                    title: {
                        display: true,
                        text: 'Value',
                        font: {
                            weight: 'bold'
                        }
                    },
                    grid: {
                        color: 'rgba(0, 0, 0, 0.05)'
                    }
                }
            },
            animation: {
                duration: 1000,
                easing: 'easeOutQuart'
            }
        }
    });
}

function updateGraph(data) {
    console.log("Updating graph with:", data);

    if (!chart) return;

    // Remove old data if chart is full
    if (chart.data.labels.length >= maxDataPoints) {
        chart.data.labels.shift();
        chart.data.datasets.forEach(dataset => dataset.data.shift());
    }

    // Add new data
    if (data.timestamps && data.values) {
        data.timestamps.forEach((timestamp, index) => {
            chart.data.labels.push(timestamp);
            chart.data.datasets[0].data.push(data.values[index]); // Traffic data
        });
    }

    chart.update(); // Refresh the chart
}

// Change chart type
function changeChartType(type) {
    chartType = type;

    if (chart) {
        chart.destroy();
    }

    initChart();
    fetchTrafficData();
}

// Update time range for chart
function updateTimeRange() {
    const select = document.getElementById('timeRangeSelect');
    maxDataPoints = parseInt(select.value);

    if (chart) {
        if (chart.data.labels.length > maxDataPoints) {
            chart.data.labels = chart.data.labels.slice(-maxDataPoints);
            chart.data.datasets.forEach(dataset => {
                dataset.data = dataset.data.slice(-maxDataPoints);
            });
            chart.update();
        }
    }
}

// Fetch traffic data
async function fetchTrafficData() {
    try {
        const response = await fetch(`${API_BASE_URL}/traffic-data`);
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        const data = await response.json();
        updateGraph(data);
    } catch (error) {
        console.error('Error fetching traffic data:', error);
    }
}

// Fetch current metrics from backend
async function fetchMetrics() {
    try {
        const response = await fetch(`${API_BASE_URL}/metrics/current`);
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        const metrics = await response.json();

        if (metrics && metrics.bandwidth !== undefined) {
            updateMetrics(metrics);
            updateChart(metrics);
            updateAnomalyScoreCard(metrics.anomaly_score);

            // Update anomaly history
            anomalyHistory.push(metrics.anomaly_score);
            if (anomalyHistory.length > 50) {
                anomalyHistory.shift();
            }

            // Update max anomaly score
            if (metrics.anomaly_score > maxAnomalyScore) {
                maxAnomalyScore = metrics.anomaly_score;
            }
        }
    } catch (error) {
        console.error('Error fetching metrics:', error);
    }

    // Fetch other data
    fetchProtocolAnomalies();
    fetchAlerts();
    fetchTrafficData();
}

// Update the anomaly score card
function updateAnomalyScoreCard(score) {
    if (score === undefined) return;

    // Update gauge value
    const gaugeValue = document.getElementById('gaugeValue');
    gaugeValue.textContent = score.toFixed(1);

    // Update gauge level
    const gaugeLevel = document.getElementById('gaugeLevel');
    const percentage = (score / 10) * 100;
    gaugeLevel.style.width = `${percentage}%`;

    // Update colors based on score
    if (score > 7) {
        gaugeValue.style.color = '#c62828';
    } else if (score > 4) {
        gaugeValue.style.color = '#ef6c00';
    } else {
        gaugeValue.style.color = '#2e7d32';
    }

    // Update stats
    document.getElementById('currentAnomalyScore').textContent = score.toFixed(1);
    document.getElementById('maxAnomalyScore').textContent = maxAnomalyScore.toFixed(1);

    // Calculate average
    const avgScore = anomalyHistory.length > 0
        ? anomalyHistory.reduce((a, b) => a + b, 0) / anomalyHistory.length
        : 0;
    document.getElementById('avgAnomalyScore').textContent = avgScore.toFixed(1);

    // Update status
    const anomalyStatus = document.getElementById('anomalyStatus');
    if (score > 7) {
        anomalyStatus.textContent = 'Critical';
        anomalyStatus.className = 'anomaly-status danger';
    } else if (score > 4) {
        anomalyStatus.textContent = 'Warning';
        anomalyStatus.className = 'anomaly-status warning';
    } else {
        anomalyStatus.textContent = 'Normal';
        anomalyStatus.className = 'anomaly-status';
    }
}

// Fetch protocol anomalies
async function fetchProtocolAnomalies() {
    try {
        const response = await fetch(`${API_BASE_URL}/protocol-anomalies`);
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        const data = await response.json();
        displayProtocolAnomalies(data.protocols || []);
    } catch (error) {
        console.error('Error fetching protocol anomalies:', error);
    }
}

// Display protocol anomalies
function displayProtocolAnomalies(protocols) {
    const container = document.getElementById('protocolContainer');
    container.innerHTML = '';

    const protocolIcons = {
        'HTTP': 'fa-globe',
        'DNS': 'fa-server',
        'TCP': 'fa-network-wired',
        'UDP': 'fa-exchange-alt',
        'ICMP': 'fa-route',
        'SMTP': 'fa-envelope',
        'FTP': 'fa-file-download'
    };

    protocols.forEach(protocol => {
        const icon = protocolIcons[protocol.name] || 'fa-code';

        // Determine severity color
        let severityClass = 'low';
        if (protocol.anomalies > 5) {
            severityClass = 'high';
        } else if (protocol.anomalies > 2) {
            severityClass = 'medium';
        }

        const protocolElement = document.createElement('div');
        protocolElement.className = `protocol-item`;
        protocolElement.innerHTML = `
            <div class="protocol-name">
                <i class="fas ${icon}"></i> ${protocol.name}
            </div>
            <div class="protocol-anomalies alert-${severityClass}">
                ${protocol.anomalies} anomalies
            </div>
        `;
        container.appendChild(protocolElement);
    });
}

// Update metrics display with animations
function updateMetrics(metrics) {
    animateCounterUpdate('packetLoss', metrics.packet_loss, '%');
    animateCounterUpdate('latency', metrics.latency, 'ms');
    animateCounterUpdate('bandwidth', metrics.bandwidth, '');

    // Display packets per second if available
    if (metrics.packets_per_sec !== undefined) {
        animateCounterUpdate('packetsPerSec', metrics.packets_per_sec, '');
    }
}

// Animate counter updates
function animateCounterUpdate(elementId, newValue, suffix) {
    const element = document.getElementById(elementId);
    if (!element) return;

    const currentText = element.textContent || '0' + suffix;
    const currentValue = parseFloat(currentText);
    const duration = 500; // ms
    const startTime = performance.now();

    function animate(time) {
        const elapsed = time - startTime;
        const progress = Math.min(elapsed / duration, 1);
        const value = currentValue + (newValue - currentValue) * progress;

        element.textContent = value.toFixed(1) + suffix;

        if (progress < 1) {
            requestAnimationFrame(animate);
        } else {
            element.textContent = newValue.toFixed(1) + suffix;
        }
    }

    requestAnimationFrame(animate);
}

// Update the traffic analysis chart
function updateChart(metrics) {
    if (!chart) return;

    const timestamp = metrics.timestamp || new Date().toLocaleTimeString();

    if (chart.data.labels.length >= maxDataPoints) {
        chart.data.labels.shift();
        chart.data.datasets.forEach(dataset => dataset.data.shift());
    }

    chart.data.labels.push(timestamp);
    chart.data.datasets[0].data.push(metrics.bandwidth);
    chart.data.datasets[1].data.push(metrics.anomaly_score);
    chart.update();
}

// Fetch alerts from backend
async function fetchAlerts() {
    try {
        const response = await fetch(`${API_BASE_URL}/alerts`);
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        const alerts = await response.json();
        displayAlerts(alerts || []);
    } catch (error) {
        console.error('Error fetching alerts:', error);
    }
}

// Display alerts in the UI with animations
function displayAlerts(alerts) {
    const alertsList = document.getElementById('alertsList');
    alertsList.innerHTML = '';

    alerts.forEach(alert => {
        const alertElement = document.createElement('div');
        alertElement.className = `alert alert-${alert.severity}`;
        alertElement.innerHTML = `
            <span>${alert.message}</span>
            <span>${alert.timestamp}</span>
        `;

        // Add alert animation
        alertElement.style.animationDelay = `${Math.random() * 0.3}s`;

        alertsList.appendChild(alertElement);
    });
}

// Clear alerts from the UI and backend
async function clearAlerts() {
    const alertsList = document.getElementById('alertsList');

    if (alertsList) {
        alertsList.innerHTML = '';

        // Call the backend API to clear alerts
        try {
            const response = await fetch(`${API_BASE_URL}/alerts/clear`, {
                method: 'POST',
            });

            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }

            console.log("All alerts cleared from server.");
        } catch (error) {
            console.error('Error clearing alerts from server:', error);
        }
    }
}

// Reset all metrics, anomaly scores, protocols and graphs
async function resetAll() {
    try {
        // Call the backend API to reset all data
        const response = await fetch(`${API_BASE_URL}/reset-all`, {
            method: 'POST',
        });

        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }

        console.log("All system data reset.");

        // Reset front-end state
        anomalyHistory = [];
        maxAnomalyScore = 0;

        // Reset UI elements
        document.getElementById('alertsList').innerHTML = '';
        document.getElementById('protocolContainer').innerHTML = '';

        // Reset metrics display
        document.getElementById('packetLoss').textContent = '0.0%';
        document.getElementById('latency').textContent = '0.0ms';
        document.getElementById('bandwidth').textContent = '0.0';
        document.getElementById('packetsPerSec').textContent = '0.0';

        // Reset anomaly score card
        document.getElementById('gaugeValue').textContent = '0.0';
        document.getElementById('gaugeLevel').style.width = '0%';
        document.getElementById('currentAnomalyScore').textContent = '0.0';
        document.getElementById('maxAnomalyScore').textContent = '0.0';
        document.getElementById('avgAnomalyScore').textContent = '0.0';
        document.getElementById('anomalyStatus').textContent = 'Normal';
        document.getElementById('anomalyStatus').className = 'anomaly-status';

        // Reset chart
        if (chart) {
            chart.data.labels = [];
            chart.data.datasets.forEach(dataset => {
                dataset.data = [];
            });
            chart.update();
        }

        // Show success notification
        showNotification('All system data has been reset successfully', 'success');

    } catch (error) {
        console.error('Error resetting system data:', error);
        showNotification('Failed to reset system data', 'error');
    }
}

// Show notification
function showNotification(message, type = 'info') {
    // Create notification element
    const notification = document.createElement('div');
    notification.className = `notification notification-${type}`;
    notification.innerHTML = `
        <span>${message}</span>
        <button onclick="this.parentElement.remove()">×</button>
    `;

    // Add to body
    document.body.appendChild(notification);

    // Auto remove after 5 seconds
    setTimeout(() => {
        if (notification.parentElement) {
            notification.remove();
        }
    }, 5000);
}

// Update UI based on monitoring state without changing the state
function updateMonitoringUI() {
    const button = document.getElementById('monitoringBtn');
    const statusIndicator = document.querySelector('.status-dot');
    const statusText = document.getElementById('monitoringStatus');

    if (monitoring) {
        button.innerHTML = '<i class="fas fa-stop"></i> Stop Monitoring';
        statusIndicator.style.backgroundColor = '#4caf50'; // Green
        statusIndicator.style.boxShadow = '0 0 5px #4caf50';
        statusText.textContent = 'System Active';
    } else {
        button.innerHTML = '<i class="fas fa-play"></i> Start Monitoring';
        statusIndicator.style.backgroundColor = '#f44336'; // Red
        statusIndicator.style.boxShadow = '0 0 5px #f44336';
        statusText.textContent = 'System Inactive';
    }
}

function toggleMonitoring() {
    monitoring = !monitoring;

    updateMonitoringUI();

    if (monitoring) {
        fetchMetrics(); // Fetch immediately
        monitoringInterval = setInterval(fetchMetrics, 3000); // Fetch metrics every 3 seconds
    } else {
        clearInterval(monitoringInterval);
    }
}