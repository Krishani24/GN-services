import React from 'react';

const Loader = ({ size = 'medium', text = 'Loading...', className = '' }) => {
  return (
    <div className={`loader-container ${className}`}>
      <div className={`loader ${size}`}>
        <div className="loader-spinner"></div>
      </div>
      {text && <p className="loader-text">{text}</p>}
    </div>
  );
};

export default Loader;
