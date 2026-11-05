import axios from 'axios';
import { paramsSerializer } from 'utils/paramsSerializer';

export default axios.create({
  baseURL: process.env.REACT_APP_API_GLOBAL_ADMIN_URL,
  paramsSerializer
});
