import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../index.css';
import CongKhoa from './CongKhoa';
import NghienCuu from '../pages/dashboard/ung-dung/nghien-cuu';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CongKhoa><NghienCuu /></CongKhoa>
  </StrictMode>,
);
