import axios from 'utils/axios';
import { getCountryIsoCode } from '../utils/country';

const getTherapistsByClinic = (clinicId) => {
  const params = { clinic_id: clinicId };
  return axios.get('therapist/list/by-clinic-id', { params })
    .then(
      res => {
        return res.data;
      }
    )
    .catch((e) => {
      return e.response.data;
    });
};

const deleteTherapistChatRoomById = (id, chatRoomId) => {
  const formData = new FormData();
  formData.append('user_id', id);
  formData.append('chat_room_id', chatRoomId);
  return axios.post('/therapist/delete-chat-room/by-id', formData, { headers: { 'Content-Type': 'multipart/form-data' } })
    .then(
      res => {
        return res.data;
      }
    )
    .catch((e) => {
      return e.response.data;
    });
};

const getPatientByPhoneNumber = (phone, patientId) => {
  let params = '';

  if (patientId !== '') {
    params = { phone: phone, patient_id: patientId };
  } else {
    params = { phone: phone };
  }

  return axios.get('patient/by-phone-number', { params: params, headers: { country: getCountryIsoCode() } })
    .then(
      res => {
        return res.data;
      }
    )
    .catch((e) => {
      // No response when the request did not reach the server.
      return e.response?.data ?? { success: false };
    });
};

const getCallAccessToken = (roomName) => {
  const params = { room_id: roomName };
  return axios.get('therapist/get-call-access-token', { params })
    .then(
      res => {
        return res.data;
      }
    )
    .catch((e) => {
      return e.response.data;
    });
};

const getTherapistsForChatroom = () => {
  return axios.get('chat/therapists')
    .then(
      res => {
        return res.data;
      }
    )
    .catch((e) => {
      return e.response.data;
    });
};

const getPhcWorkersForChatroom = () => {
  return axios.get('chat/phc-workers')
    .then(
      res => {
        return res.data;
      }
    )
    .catch((e) => {
      return e.response.data;
    });
};

export const Therapist = {
  getTherapistsByClinic,
  deleteTherapistChatRoomById,
  getPatientByPhoneNumber,
  getCallAccessToken,
  getTherapistsForChatroom,
  getPhcWorkersForChatroom
};
