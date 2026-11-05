import axios from 'axios';
import { paramsSerializer } from 'utils/paramsSerializer';

// Add a request interceptor
const adminaxiosInstance = axios.create({
  baseURL: process.env.REACT_APP_ADMIN_API_BASE_URL,
  paramsSerializer
});

export default adminaxiosInstance;
