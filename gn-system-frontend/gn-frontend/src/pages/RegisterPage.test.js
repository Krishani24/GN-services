import React from 'react';
import { createRoot } from 'react-dom/client';
import { act, Simulate } from 'react-dom/test-utils';
import { MemoryRouter } from 'react-router-dom';
import RegisterPage from './RegisterPage';

jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ registerCitizen: jest.fn() }) }));
jest.mock('../components/GNDivisionSearch', () => () => null);
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: key => key }),
  Trans: () => null,
}));

test('mobile field keeps ten ASCII digits for typing and pasting', () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => root.render(<MemoryRouter><RegisterPage /></MemoryRouter>));
  const input = container.querySelector('input[type="tel"]');

  expect(input).not.toBeNull();
  expect(input.inputMode).toBe('numeric');
  expect(input.maxLength).toBe(10);
  expect(input.minLength).toBe(10);

  act(() => Simulate.change(input, { target: { value: '0771234567' } }));
  expect(input.value).toBe('0771234567');

  act(() => Simulate.change(input, { target: { value: '07712345678' } }));
  expect(input.value).toBe('0771234567');

  act(() => Simulate.change(input, { target: { value: '077abc123456789' } }));
  expect(input.value).toBe('0771234567');

  act(() => root.unmount());
  container.remove();
});
