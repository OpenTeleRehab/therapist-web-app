import { isCancel } from 'axios';
import axios from 'utils/axios';
import { getCountryIsoCode } from 'utils/country';

const getPatients = payload => {
  return axios.get('/patient/list/by-therapist-id', { params: payload, headers: { country: getCountryIsoCode() } })
    .then(
      res => {
        return res.data;
      }
    )
    .catch((e) => {
      return e.response.data;
    });
};

const getPatient = id => {
  return axios.get(`/patient/id/${id}`, { headers: { country: getCountryIsoCode() } })
    .then(
      res => {
        return res.data;
      }
    )
    .catch((e) => {
      return e.response.data;
    });
};

const getPatientsByIds = payload => {
  return axios.get('/patient/list/by-ids', { params: payload, headers: { country: getCountryIsoCode() } })
    .then(
      res => {
        return res.data;
      }
    )
    .catch((e) => {
      return e.response.data;
    });
};

const getPatientsForChatroom = () => {
  if (window.chatRoomAbortController !== undefined) {
    window.chatRoomAbortController.abort();
  }

  window.chatRoomAbortController = new AbortController();

  return axios.get('/patient/list-for-chatroom', {
    signal: window.chatRoomAbortController.signal,
    headers: { country: getCountryIsoCode() }
  })
    .then(
      res => {
        return res.data;
      }
    )
    .catch((e) => {
      if (isCancel(e)) {
        return e;
      }
      return e.response.data;
    });
};

export const Patient = {
  getPatients,
  getPatient,
  getPatientsByIds,
  getPatientsForChatroom
};
