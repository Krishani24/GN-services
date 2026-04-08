// Form validation utilities

export const validateEmail = (email) => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
};

export const validatePassword = (password) => {
  // At least 6 characters, 1 uppercase, 1 lowercase, 1 number
  const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)[a-zA-Z\d@$!%*?&]{6,}$/;
  return passwordRegex.test(password);
};

export const validatePhone = (phone) => {
  // Sri Lankan phone number format
  const phoneRegex = /^(\+94|0)[1-9][0-9]{8}$/;
  return phoneRegex.test(phone);
};

export const validateNIC = (nic) => {
  // Sri Lankan NIC format (old: 9 digits + V/X, new: 12 digits)
  const nicRegex = /^([0-9]{9}[vVxX]|[0-9]{12})$/;
  return nicRegex.test(nic);
};

export const validateRequired = (value) => {
  return value && value.toString().trim().length > 0;
};

export const validateMinLength = (value, minLength) => {
  return value && value.length >= minLength;
};

export const validateMaxLength = (value, maxLength) => {
  return !value || value.length <= maxLength;
};

export const validateNumeric = (value) => {
  return !isNaN(value) && !isNaN(parseFloat(value));
};

export const validateDate = (date) => {
  const dateObj = new Date(date);
  return dateObj instanceof Date && !isNaN(dateObj);
};

export const validateFutureDate = (date) => {
  const dateObj = new Date(date);
  const now = new Date();
  return dateObj > now;
};

export const validateFileSize = (file, maxSizeInMB = 5) => {
  if (!file) return false;
  const maxSizeInBytes = maxSizeInMB * 1024 * 1024;
  return file.size <= maxSizeInBytes;
};

export const validateFileType = (file, allowedTypes = []) => {
  if (!file) return false;
  return allowedTypes.includes(file.type);
};

// Form validation helper
export const validateForm = (formData, rules) => {
  const errors = {};

  Object.keys(rules).forEach(field => {
    const value = formData[field];
    const fieldRules = rules[field];

    if (fieldRules.required && !validateRequired(value)) {
      errors[field] = `${field} is required`;
      return;
    }

    if (value && fieldRules.email && !validateEmail(value)) {
      errors[field] = 'Please enter a valid email address';
      return;
    }

    if (value && fieldRules.password && !validatePassword(value)) {
      errors[field] = 'Password must be at least 6 characters with uppercase, lowercase, and number';
      return;
    }

    if (value && fieldRules.phone && !validatePhone(value)) {
      errors[field] = 'Please enter a valid phone number';
      return;
    }

    if (value && fieldRules.nic && !validateNIC(value)) {
      errors[field] = 'Please enter a valid NIC number';
      return;
    }

    if (value && fieldRules.minLength && !validateMinLength(value, fieldRules.minLength)) {
      errors[field] = `Minimum ${fieldRules.minLength} characters required`;
      return;
    }

    if (value && fieldRules.maxLength && !validateMaxLength(value, fieldRules.maxLength)) {
      errors[field] = `Maximum ${fieldRules.maxLength} characters allowed`;
      return;
    }

    if (value && fieldRules.numeric && !validateNumeric(value)) {
      errors[field] = 'Please enter a valid number';
      return;
    }

    if (value && fieldRules.date && !validateDate(value)) {
      errors[field] = 'Please enter a valid date';
      return;
    }

    if (value && fieldRules.futureDate && !validateFutureDate(value)) {
      errors[field] = 'Please select a future date';
      return;
    }

    if (value && fieldRules.fileSize && !validateFileSize(value, fieldRules.fileSize)) {
      errors[field] = `File size must be less than ${fieldRules.fileSize}MB`;
      return;
    }

    if (value && fieldRules.fileType && !validateFileType(value, fieldRules.fileType)) {
      errors[field] = `File type not allowed. Allowed types: ${fieldRules.fileType.join(', ')}`;
      return;
    }
  });

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
};
