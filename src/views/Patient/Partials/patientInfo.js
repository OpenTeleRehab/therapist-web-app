import React, { useState, useEffect, useContext } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import * as ROUTES from 'variables/routes';
import settings from 'settings';
import moment from 'moment';
import PropTypes from 'prop-types';
import {
  Tooltip,
  OverlayTrigger,
  Dropdown,
  DropdownButton,
  Button
} from 'react-bootstrap';

import { BsFillChatSquareFill } from 'react-icons/bs';
import { FaPhoneAlt, FaEnvelope } from 'react-icons/fa';
import CustomPhoneNumber from 'utils/phoneNumber';
import EllipsisText from 'react-ellipsis-text';
import { getCountryName } from 'utils/country';
import AgeCalculation from 'utils/age';
import { activateDeactivateAccount, deleteAccount } from 'store/user/actions';
import { getPatient } from 'store/patient/actions';
import { getOrganizationTherapistAndMaxSms } from 'store/organization/actions';
import CreatePatient from 'views/Patient/create';
import Dialog from 'components/Dialog';
import {
  abandonUnsentCall,
  getChatRooms,
  selectRoom,
  setIsOnChatPage,
  sendPodcastNotification
} from '../../../store/rocketchat/actions';
import { loadMessagesInRoom, sendNewMessage } from '../../../utils/rocketchat';
import { markMessagesAsRead } from '../../../utils/chat';
import RocketchatContext from '../../../context/RocketchatContext';
import { showErrorNotification } from '../../../store/notification/actions';
import { generateHash } from '../../../utils/general';
import { CALL_STATUS } from '../../../variables/rocketchat';
import customColorScheme from '../../../utils/customColorScheme';
import _ from 'lodash';
import Message from '../message';
import CallingButton from '../../../components/CallingButton';
import SmsButton from '../../../components/SmsButton';
import { getTherapistMessage } from '../../../store/message/actions';
import TransferPatient from '../transfer';
import { USER_GROUPS, USER_ROLES } from '../../../variables/user';
import { mutation } from '../../../store/rocketchat/mutations';
import useDialog from 'components/V2/Dialog';
import ReferralPatientForm from '../PatientReferral/Partials/referralForm';
import PhcTransfer from './phcTransfer';
import { useKeycloak } from '@react-keycloak/web';
import { useUpdate } from 'hooks/useUpdate';
import useToast from 'components/V2/Toast';
import { useAlertDialog } from 'components/V2/AlertDialog';
import { END_POINTS } from 'variables/endPoint';

const PatientInfo = ({ id, translate }) => {
  const dispatch = useDispatch();
  const patient = useSelector(state => state.patient.patient);
  const { keycloak } = useKeycloak();
  const { profile } = useSelector((state) => state.auth);
  const { openDialog } = useDialog();
  const { showToast } = useToast();
  const { showAlert } = useAlertDialog();
  const therapist = useSelector(state => state.auth.profile);
  const countries = useSelector(state => state.country.countries);
  const { authToken, chatRooms } = useSelector(state => state.rocketchat);
  const { colorScheme } = useSelector(state => state.colorScheme);
  const [editId, setEditId] = useState('');
  const [show, setShow] = useState(false);
  const [showTransferDialog, setShowTransferDialog] = useState(false);
  const [showActivateDeactivateDialog, setShowActivateDeactivateDialog] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [disabledConfirmButton, setDisabledConfirmButton] = useState(false);
  const [isSecondaryTherapist, setIsSecondaryTherapist] = useState(false);
  const [showMessageDialog, setShowMessageDialog] = useState(false);
  const navigate = useNavigate();
  const chatSocket = useContext(RocketchatContext);
  const [phone, setPhone] = useState('');
  const [maxSms, setMaxSms] = useState(2);
  const [reachMaxSms, setReachMaxSms] = useState(false);
  const { mutate: counterReferral } = useUpdate(END_POINTS.PATIENT_REFERRAL_ASSIGNMENT);

  const [formFields, setFormFields] = useState({
    name: '',
    id: '',
    phone: '',
    date_of_birth: '',
    country: '',
    note: '',
    enabled: ''
  });

  useEffect(() => {
    if (id && countries.length) {
      dispatch(getPatient(id)).then(result => {
        // No access to this patient (e.g. URL opened by another therapist): back to the patient list.
        if (!result) {
          navigate(ROUTES.PATIENT, { replace: true });
        }
      });
    }
  }, [dispatch, id, countries]);

  useEffect(() => {
    if (id && patient && countries.length) {
      setPhone(patient.phone);
      setFormFields({
        name: patient.last_name + ' ' + patient.first_name || '',
        id: patient.id || '',
        phone: CustomPhoneNumber(patient.dial_code, patient.phone) || '',
        date_of_birth: moment(patient.date_of_birth, 'YYYY-MM-DD').locale('en').format(settings.date_format) || '',
        country: getCountryName(patient.country_id, countries),
        note: patient.note || '',
        age: AgeCalculation(patient.date_of_birth, translate) || '',
        chat_user_id: patient.chat_user_id || '',
        enabled: patient.enabled
      });
      setIsSecondaryTherapist(profile.type === USER_GROUPS.THERAPIST ? patient.secondary_therapists?.includes(profile.id) : patient.supplementary_phc_workers?.includes(profile.id));
    }
  }, [id, translate, profile, patient, countries]);

  useEffect(() => {
    if (therapist) {
      dispatch(
        getOrganizationTherapistAndMaxSms(process.env.REACT_APP_NAME))
        .then(r => {
          if (r) {
            setMaxSms(profile.type === USER_GROUPS.THERAPIST ? r.max_sms_per_week : r.max_phc_sms_per_week);
            dispatch(getTherapistMessage()).then(result => {
              if (result) {
                if ((profile.type === USER_GROUPS.THERAPIST && result >= r.max_sms_per_week) || (profile.type === USER_GROUPS.PHC_WORKER && result >= r.max_phc_sms_per_week)) {
                  setReachMaxSms(true);
                } else {
                  setReachMaxSms(false);
                }
              }
            });
          }
        });
    }
  }, [therapist]);

  // Depends on the room count, not the array: an empty result stores a new [] that would request the rooms again.
  useEffect(() => {
    if (authToken && therapist && therapist.chat_user_id && therapist.chat_rooms.length && chatRooms.length === 0 && countries.length) {
      dispatch(getChatRooms());
    }
    dispatch(setIsOnChatPage(false));
  }, [dispatch, authToken, therapist, chatRooms.length, countries]);

  const handleEdit = (id) => {
    setEditId(id);
    setShow(true);
  };

  const handleTransfer = () => {
    if (profile.type === USER_GROUPS.PHC_WORKER) {
      openDialog({
        title: translate('common.transfer_patient'),
        content: <PhcTransfer patientId={parseInt(id)} />
      });
    } else {
      setShowTransferDialog(true);
    }
  };

  const handleReferral = () => {
    openDialog({
      title: translate('patient.referral'),
      content: <ReferralPatientForm patientId={parseInt(id)} />
    });
  };

  const handleClose = () => {
    setEditId('');
    setShow(false);
  };

  const handleActivateDeactivateAccount = () => {
    setShowActivateDeactivateDialog(true);
  };

  const handleActivateDeactivateDialogClose = () => {
    setShowActivateDeactivateDialog(false);
  };

  const handleActivateDeactivateDialogConfirm = (id, enabled) => {
    setDisabledConfirmButton(true);
    dispatch(activateDeactivateAccount(id, { enabled: enabled })).then(result => {
      if (result) {
        handleActivateDeactivateDialogClose();
        setDisabledConfirmButton(false);
      }
    });
  };

  const handleDeleteAccount = () => {
    setShowDeleteDialog(true);
  };

  const handleDeleteDialogClose = () => {
    setShowDeleteDialog(false);
  };

  const handleDeleteDialogConfirm = (id) => {
    setDisabledConfirmButton(true);
    dispatch(deleteAccount(id)).then(result => {
      if (result) {
        handleDeleteDialogClose();
        setDisabledConfirmButton(false);
        navigate(ROUTES.PATIENT);
      }
    });
  };

  const handleSelectRoomToChat = () => {
    if (id && patient) {
      const findIndex = chatRooms.findIndex(r => r.u._id === patient.chat_user_id);

      if (findIndex !== -1 && patient.enabled) {
        dispatch(selectRoom(chatRooms[findIndex]));
        loadMessagesInRoom(chatSocket, chatRooms[findIndex].rid, therapist.id);
        navigate(ROUTES.CHAT_OR_CALL);
      } else {
        dispatch(showErrorNotification('chat_or_call', 'error_message.chat_nonactivated'));
      }
    }
  };

  const handleSelectRoomToCall = () => {
    if (id && patient) {
      const chatRoom = chatRooms.find(r => r.u._id === patient.chat_user_id);

      if (chatRoom && patient.enabled) {
        const _id = generateHash();
        const { rid } = chatRoom;
        const msg = CALL_STATUS.AUDIO_STARTED;
        const notification = {
          _id,
          rid,
          identity: chatRoom.u.username,
          title: therapist.first_name + ' ' + therapist.last_name,
          body: msg,
          translatable: false
        };

        // The calling screen works on the call message the server sends back, so it only opens once the message is
        // sent; and the patient is only notified once the server has it, rather than rung for a call that doesn't exist.
        // If the server then refuses it or never answers, the calling screen closes again.
        const isSent = sendNewMessage(
          chatSocket,
          { _id, rid, msg },
          () => dispatch(sendPodcastNotification(notification)),
          () => dispatch(abandonUnsentCall(_id))
        );
        if (!isSent) {
          dispatch(showErrorNotification('toast_title.error_message', 'error_message.server_error'));
          return;
        }

        dispatch(selectRoom(chatRoom));
        dispatch(mutation.setHasStartedCallSuccess(true));
        dispatch(mutation.showIncomingCallSuccess(true));
        loadMessagesInRoom(chatSocket, rid, therapist.id);
        setTimeout(() => {
          markMessagesAsRead(chatSocket, rid, therapist.id);
        }, 1000);
        navigate(ROUTES.CHAT_OR_CALL);
      } else {
        dispatch(showErrorNotification('chat_or_call', 'error_message.chat_nonactivated'));
      }
    }
  };

  const handleCheckMaxSms = () => {
    dispatch(getTherapistMessage()).then(rs => {
      if (rs) {
        if (rs >= maxSms) {
          setReachMaxSms(true);
        } else {
          setReachMaxSms(false);
        }
      }
    });
  };

  const handleCounterReferral = (patientId) => {
    showAlert({
      title: translate('counter_referral.confirmation.title'),
      message: translate('counter_referral.confirmation.message'),
      onConfirm: () => {
        counterReferral({ id: `${patientId}/counter-referral` }, {
          onSuccess: (res) => {
            showToast({
              title: translate('counter_referral.toast.title'),
              message: translate(res.message),
            });
            navigate(ROUTES.PATIENT);
          }
        });
      },
    });
  };

  return (
    <>
      <div className="btn-toolbar mb-2 mb-md-0 d-flex float-end mt-3">
        <SmsButton
          reachMaxSms={reachMaxSms}
          maxSms={maxSms}
          aria-label="Call"
          variant="link"
          className="me-2 btn-circle-lg btn-light-blue"
          onClick={() => setShowMessageDialog(true)}
        >
          <FaEnvelope size={20} />
        </SmsButton>
        <CallingButton
          aria-label="Call"
          variant="link"
          className="me-2 btn-circle-lg btn-light-blue"
          onClick={() => handleSelectRoomToCall()}
        >
          <FaPhoneAlt size={20} />
        </CallingButton>
        <Button
          aria-label="Chat"
          variant="link"
          className="me-4 btn-circle-lg btn-light-blue"
          onClick={() => handleSelectRoomToChat()}
        >
          <BsFillChatSquareFill size={20} />
        </Button>
        {!isSecondaryTherapist &&
          <DropdownButton align="end" variant="primary" title={translate('common.action')} className="me-3">
            <Dropdown.Item onClick={() => handleEdit(formFields.id)}>{translate('common.edit_info')}</Dropdown.Item>
            <Dropdown.Item onClick={() => handleTransfer()}>{translate('common.transfer')}</Dropdown.Item>
            {(keycloak.hasRealmRole(USER_ROLES.MANAGE_PATIENT_REFERRAL_ASSIGNMENT) && patient?.referral_status) && (
              <Dropdown.Item onClick={() => handleCounterReferral(id)}>{translate('common.counter_referral')}</Dropdown.Item>
            )}
            {keycloak.hasRealmRole(USER_ROLES.MANAGE_PATIENT_REFERRAL) && (
              <Dropdown.Item
                onClick={handleReferral}
                disabled={['accepted', 'invited'].includes(patient?.referral_status)}
              >
                {translate('patient.referral')}
              </Dropdown.Item>
            )}
            <Dropdown.Item onClick={handleActivateDeactivateAccount}>{formFields.enabled ? translate('patient.deactivate_account') : translate('patient.activate_account')}</Dropdown.Item>
            <Dropdown.Item onClick={handleDeleteAccount} disabled={formFields.enabled}>{translate('patient.delete_account')}</Dropdown.Item>
          </DropdownButton>
        }
      </div>
      <div className="p-3">
        <h4 className="mb-">{formFields.name}</h4>
        <div className="patient-info">
          <span className="me-4"><strong>{translate('common.label_id')}</strong> {formFields.id}</span>
          <span className="me-4"><strong>{translate('common.mobile_number')}</strong>: {formFields.phone}</span>
          <span className="me-4"><strong>{translate('common.dob')}</strong> {formFields.date_of_birth} ({formFields.age})</span>
          <span className="me-4"><strong>{translate('common.label_country')}</strong> {formFields.country}</span>
          <span className="me-4">
            <strong>{translate('common.note')} </strong>
            <OverlayTrigger
              overlay={<Tooltip id="button-tooltip-2">{ formFields.note }</Tooltip>}
            >
              <span className="card-title">
                <EllipsisText text={formFields.note} length={settings.noteMaxLength} />
              </span>
            </OverlayTrigger>
          </span>
        </div>
      </div>

      {show && <CreatePatient handleClose={handleClose} show={show} editId={editId} />}
      {showTransferDialog && <TransferPatient show={showTransferDialog} patientId={parseInt(id)} therapist={therapist} handleClose={() => setShowTransferDialog(false)} />}

      <Dialog
        show={showActivateDeactivateDialog}
        title={translate('patient.activate_deactivate_confirmation_title')}
        cancelLabel={translate('common.no')}
        onCancel={handleActivateDeactivateDialogClose}
        confirmLabel={translate('common.yes')}
        onConfirm={() => handleActivateDeactivateDialogConfirm(formFields.id, formFields.enabled ? 0 : 1)}
        disabledConfirmButton={disabledConfirmButton}
      >
        <p>{translate('patient.activate_deactivate_confirmation_message', { status: formFields.enabled ? translate('patient.deactivate') : translate('patient.activate') })}</p>
      </Dialog>
      <Dialog
        show={showDeleteDialog}
        title={translate('patient.delete_account')}
        cancelLabel={translate('common.no')}
        onCancel={handleDeleteDialogClose}
        confirmLabel={translate('common.yes')}
        onConfirm={() => handleDeleteDialogConfirm(formFields.id, 1)}
        disabledConfirmButton={disabledConfirmButton}
      >
        <p>{translate('patient.delete_confirmation_message')}</p>
      </Dialog>
      {showMessageDialog && <Message patientId={id} phone={phone} show={showMessageDialog} handleClose={() => setShowMessageDialog(false) } handleCheckMaxSms={handleCheckMaxSms} reachMaxSms={reachMaxSms} />}
      { !_.isEmpty(colorScheme) && customColorScheme(colorScheme) }
    </>
  );
};

PatientInfo.propTypes = {
  id: PropTypes.string,
  translate: PropTypes.func
};

export default PatientInfo;
