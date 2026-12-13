import React, { useMemo } from 'react';
import { Line } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Filler,
  Legend,
} from 'chart.js';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Filler,
  Legend
);

/**
 * Readable mood chart: y-axis shows mood bands, tooltips show emotion names.
 */
const MoodTrendChart = ({ chartData, height = 280 }) => {
  const data = useMemo(() => {
    if (!chartData) return null;
    return {
      labels: chartData.labels,
      datasets: [
        {
          fill: true,
          label: 'Mood level',
          data: chartData.scores,
          borderColor: '#6FB087',
          backgroundColor: 'rgba(111, 176, 135, 0.16)',
          tension: 0.4,
          pointBackgroundColor: chartData.hasData.map((has) =>
            has ? '#FFFCF6' : 'rgba(46,53,40,0.15)'
          ),
          pointBorderColor: chartData.hasData.map((has) =>
            has ? '#6FB087' : 'rgba(46,53,40,0.25)'
          ),
          pointBorderWidth: 2,
          pointRadius: chartData.hasData.map((has) => (has ? 5 : 3)),
          spanGaps: true,
        },
      ],
    };
  }, [chartData]);

  const options = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: 'rgba(255, 252, 246, 0.98)',
          titleColor: '#2E3528',
          bodyColor: 'rgba(46, 53, 40, 0.75)',
          borderColor: 'rgba(46, 53, 40, 0.1)',
          borderWidth: 1,
          padding: 12,
          displayColors: false,
          callbacks: {
            title: (items) => {
              const i = items[0].dataIndex;
              return chartData.labels[i];
            },
            label: (ctx) => {
              const i = ctx.dataIndex;
              if (!chartData.hasData[i]) return 'No check-in this day';
              return [
                `Emotion: ${chartData.emotions[i]}`,
                `Mood band: ${chartData.bands[i]}`,
                `Signals logged: ${chartData.interactions[i]}`,
              ];
            },
          },
        },
      },
      scales: {
        y: {
          min: 0,
          max: 10,
          grid: { color: 'rgba(46, 53, 40, 0.06)' },
          ticks: {
            color: 'rgba(46, 53, 40, 0.55)',
            stepSize: 2.5,
            callback: (value) => {
              if (value >= 7.5) return 'Lifted';
              if (value >= 5.5) return 'Balanced';
              if (value >= 3.5) return 'Uneasy';
              if (value === 0) return 'Heavy';
              return '';
            },
          },
        },
        x: {
          grid: { display: false },
          ticks: { color: 'rgba(46, 53, 40, 0.55)' },
        },
      },
    }),
    [chartData]
  );

  if (!data) return null;

  return (
    <div style={{ height, width: '100%' }}>
      <Line data={data} options={options} />
    </div>
  );
};

export default MoodTrendChart;
