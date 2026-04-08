import React, { createContext, useContext, useState } from 'react';

const AppContext = createContext();

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};

export const AppProvider = ({ children }) => {
  const [notifications, setNotifications] = useState([]);

  const handleError = (error) => {
    console.error('Error:', error);
    // You can implement toast notifications here
    alert(`Error: ${error.message || error}`);
  };

  const handleSuccess = (message) => {
    console.log('Success:', message);
    // You can implement toast notifications here
    alert(`Success: ${message}`);
  };

  const value = {
    handleError,
    handleSuccess,
    notifications,
  };

  return (
    <AppContext.Provider value={value}>
      {children}
    </AppContext.Provider>
  );
};
