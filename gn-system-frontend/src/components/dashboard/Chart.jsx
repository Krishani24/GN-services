import React from 'react';
import Card from '../common/Card';

const Chart = ({
  title,
  subtitle,
  data,
  type = 'bar',
  className = '',
}) => {
  // Simple chart representation (in a real app, you'd use a charting library)
  const renderChart = () => {
    if (!data || data.length === 0) {
      return <div className="chart-placeholder">No data available</div>;
    }

    switch (type) {
      case 'bar':
        return (
          <div className="bar-chart">
            {data.map((item, index) => (
              <div key={index} className="bar-item">
                <div className="bar-label">{item.label}</div>
                <div className="bar-container">
                  <div
                    className="bar-fill"
                    style={{ width: `${(item.value / Math.max(...data.map(d => d.value))) * 100}%` }}
                  >
                    <span className="bar-value">{item.value}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        );

      case 'pie':
        return (
          <div className="pie-chart">
            {data.map((item, index) => (
              <div key={index} className="pie-item">
                <div
                  className="pie-segment"
                  style={{
                    backgroundColor: item.color,
                    transform: `rotate(${index * (360 / data.length)}deg)`,
                  }}
                />
                <div className="pie-label">
                  <span
                    className="pie-color-dot"
                    style={{ backgroundColor: item.color }}
                  />
                  {item.label}: {item.value}
                </div>
              </div>
            ))}
          </div>
        );

      default:
        return <div className="chart-placeholder">Chart type not supported</div>;
    }
  };

  return (
    <Card title={title} subtitle={subtitle} className={`chart-card ${className}`}>
      <div className="chart-container">
        {renderChart()}
      </div>
    </Card>
  );
};

export default Chart;
