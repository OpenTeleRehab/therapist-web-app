import axios from 'axios';
import { paramsSerializer } from 'utils/paramsSerializer';
import { blockRequestsWhenOffline } from 'utils/offline';

export default blockRequestsWhenOffline(axios.create({
  baseURL: process.env.REACT_APP_API_GLOBAL_ADMIN_URL,
  paramsSerializer
}));
