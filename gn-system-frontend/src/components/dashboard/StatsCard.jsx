import React from 'react';
import Card from '../common/Card';

const StatsCard = ({
  title,
  value,
  subtitle,
  icon,
  trend,
  trendValue,
  className = '',
}) => {
  return (
    <Card className={`stats-card ${className}`}>
      <div className="stats-card-content">
        <div className="stats-card-header">
          <div className="stats-card-icon">
            {icon}
          </div>
          <div className="stats-card-info">
            <h3 className="stats-card-title">{title}</h3>
            <div className="stats-card-value">{value}</div>
            {subtitle && (
              <div className="stats-card-subtitle">{subtitle}</div>
            )}
          </div>
        </div>

        {trend && trendValue && (
          <div className={`stats-card-trend ${trend}`}>
            <span className="trend-icon">
              {trend === 'up' ? '↗' : trend === 'down' ? '↘' : '→'}
            </span>
            <span className="trend-value">{trendValue}</span>
          </div>
        )}
      </div>
    </Card>
  );
};

export default StatsCard;
