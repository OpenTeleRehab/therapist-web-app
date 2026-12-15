import axios from 'axios';
import { blockRequestsWhenOffline } from 'utils/offline';
import keycloak from './keycloak';
import { paramsSerializer } from 'utils/paramsSerializer';

const HEADER_ACCEPT = 'Accept';
const HEADER_CONTENT_TYPE = 'Content-Type';
const HEADER_AUTHORIZATION = 'Authorization';

const AUTHORIZATION_BEARER = 'Bearer';
const CONTENT_TYPE_JSON = 'application/json';
const TOKEN_VALIDITY = 450;

// Also used by services that call axios directly.
axios.defaults.paramsSerializer = paramsSerializer;

// Add a request interceptor
const axiosInstance = axios.create({
  baseURL: process.env.REACT_APP_API_BASE_URL,
  paramsSerializer
});

axiosInstance.interceptors.request.use(
  async (config) => {
    let { token } = keycloak;
    config.headers.set(HEADER_ACCEPT, CONTENT_TYPE_JSON);
    // axios 1.x serializes FormData to JSON when the content type is JSON.
    if (!(config.data instanceof FormData)) {
      config.headers.set(HEADER_CONTENT_TYPE, CONTENT_TYPE_JSON, false);
    }
    if (token) {
      try {
        const tokenRefreshed = await keycloak.updateToken(TOKEN_VALIDITY);
        if (tokenRefreshed) {
          axios.put(
            process.env.REACT_APP_API_BASE_URL + '/user/update-last-access',
            {},
            {
              headers: {
                [HEADER_ACCEPT]: CONTENT_TYPE_JSON,
                [HEADER_CONTENT_TYPE]: CONTENT_TYPE_JSON,
                [HEADER_AUTHORIZATION]: `${AUTHORIZATION_BEARER} ${keycloak.token}`
              }
            }
          );
        }
        token = tokenRefreshed ? keycloak.token : token;
        config.headers.set(HEADER_AUTHORIZATION, `${AUTHORIZATION_BEARER} ${token}`);
      } catch (e) {
        keycloak.logout({ redirectUri: window.location.origin });
      }
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Runs before the interceptor above, so no token refresh is attempted while offline either.
blockRequestsWhenOffline(axiosInstance);
// Also covers services that call axios directly.
blockRequestsWhenOffline(axios);

export default axiosInstance;
