import React, { useState, useEffect } from 'react';
import { Col, Form, Row } from 'react-bootstrap';
import Dialog from 'components/Dialog';
import Chip from '../../components/Chip';
import { useSelector, useDispatch } from 'react-redux';
import { getTranslate } from 'react-localize-redux';
import Datetime from 'components/DateTime';
import PropTypes from 'prop-types';
import settings from 'settings';
import moment from 'moment';
import { useList } from 'hooks/useList';
import { END_POINTS } from 'variables/endPoint';

import PhoneInput from 'react-phone-input-2';
import 'react-phone-input-2/lib/style.css';
import Select from 'react-select';

import { createUser, updateUser } from 'store/user/actions';
import { getProfile } from 'store/auth/actions';
import { getTherapistsByClinic } from 'store/therapist/actions';
import { deleteTransfer, getTransfers } from '../../store/transfer/actions';
import { Therapist as therapistService } from 'services/therapist';
import { User as patientService } from 'services/user';
import { getPatient, clearPatient } from 'store/patient/actions';

import { getCountryName, getCountryIsoCode } from 'utils/country';
import { getClinicName, getClinicIdentity } from 'utils/clinic';
import { getRegionName } from 'utils/region';
import { getProvinceName } from 'utils/province';
import { getChatRooms } from 'utils/therapist';
import AgeCalculation from 'utils/age';
import { Rocketchat } from 'services/roketchat';
import { LOCATIONS } from 'variables/location';
import _ from 'lodash';
import { USER_GROUPS } from 'variables/user';
import { getPhcServiceIdentity, getPhcServiceName } from 'utils/phcService';
import { useMutationAction } from 'hooks/useMutationAction';
import { normalizePhone } from 'utils/phoneNumber';

const CreatePatient = ({ show, handleClose, editId }) => {
  const dispatch = useDispatch();
  const localize = useSelector((state) => state.localize);
  const translate = getTranslate(localize);
  const patient = useSelector(state => state.patient.patient);

  const countries = useSelector(state => state.country.countries);
  const clinics = useSelector(state => state.clinic.clinics);
  const { profile } = useSelector((state) => state.auth);
  const { transfers } = useSelector(state => state.transfer);
  const definedCountries = useSelector(state => state.country.definedCountries);
  const { languages } = useSelector(state => state.language);

  const { data: { data: provinces } = {} } = useList(END_POINTS.PROVINCE);
  const { data: { data: regions } = {} } = useList(END_POINTS.REGION);
  const { data: { data: phcServices } = {} } = useList(END_POINTS.PHC_SERVICES, {}, { enabled: profile?.type === USER_GROUPS.PHC_WORKER });
  const { mutate: phcWorkersDeleteChatRoom } = useMutationAction(END_POINTS.PHC_WORKERS_DELETE_CHAT_ROOM);
  const { data: userOptions } = useList(END_POINTS.USER_OPTION_LIST);

  const [errorCountry, setErrorCountry] = useState(false);
  const [errorClinic, setErrorClinic] = useState(false);
  const [errorFirstName, setErrorFirstName] = useState(false);
  const [errorLastName, setErrorLastName] = useState(false);
  const [errorClass, setErrorClass] = useState('');
  const [errorPhoneMessage, setErrorPhoneMessage] = useState('');
  const [errorGender, setErrorGender] = useState(false);
  const [errorInvalidDob, setErrorInvalidDob] = useState(false);
  const [errorLocation, setErrorLocation] = useState(false);
  const [errorDateOfBirth, setErrorDateOfBirth] = useState(false);
  const [selectedTherapists, setSelectedTherapists] = useState([]);
  const [originalSecondaryTherapists, setOriginalSecondaryTherapists] = useState([]);
  const [patientChatUserId, setPatientChatUserId] = useState('');
  const [pendingTransfers, setPendingTransfers] = useState([]);
  const [locale, setLocale] = useState('en-us');

  const { authToken, authUserId } = useSelector(state => state.rocketchat);

  const [formFields, setFormFields] = useState({
    first_name: '',
    last_name: '',
    country_id: '',
    clinic_id: '',
    phone: '',
    gender: '',
    clinic_identity: '',
    phc_service_identity: '',
    note: '',
    date_of_birth: '',
    age: '',
    therapist_identity: '',
    phc_worker_identity: '',
    location: ''
  });
  const [dob, setDob] = useState('');

  useEffect(() => {
    if (editId && countries.length) {
      dispatch(getPatient(editId));
    }
  }, [dispatch, editId, countries]);

  useEffect(() => {
    if (show && !editId) {
      dispatch(clearPatient());
    }
  }, [show, editId, dispatch]);

  useEffect(() => {
    if (languages.length && profile) {
      const language = languages.find(lang => lang.id === profile.language_id);
      if (language) {
        setLocale(language.code);
      } else {
        setLocale('en-us');
      }
    }
  }, [languages, profile]);

  useEffect(() => {
    if (profile?.type === USER_GROUPS.THERAPIST) {
      dispatch(getTherapistsByClinic(profile.clinic_id));
    }
    dispatch(getTransfers());
  }, [dispatch, profile]);

  useEffect(() => {
    const arr = [];
    const filteredTransfers = transfers.filter(item => item.patient_id === editId && item.therapist_type === 'supplementary') || [];
    if (filteredTransfers.length) {
      _.forEach(filteredTransfers, x => arr.push({ id: x.id, therapist_id: x.to_therapist_id, status: x.status, first_name: x.to_therapist.first_name, last_name: x.to_therapist.last_name }));
    }
    setPendingTransfers(previousTransfers => _.uniqBy([...previousTransfers, ...arr], 'therapist_id'));
  }, [transfers, editId]);

  const options = [];
  if (profile && userOptions?.data?.length) {
    (userOptions?.data || []).forEach(function (user) {
      if (!_.some(pendingTransfers, pendingTransfer => pendingTransfer.therapist_id === user.id && pendingTransfer.status === 'invited') && Number(user.id) !== Number(profile.id)) {
        options.push({ value: user.id, label: translate('common.user.full_name', { lastName: user.last_name, firstName: user.first_name }) });
      }
    });
  }

  useEffect(() => {
    if (editId && patient) {
      const editingData = patient;
      setFormFields({
        first_name: editingData.first_name || '',
        last_name: editingData.last_name || '',
        country_id: editingData.country_id || '',
        clinic_id: editingData.clinic_id || '',
        phc_service_id: editingData.phc_service_id || '',
        phone: editingData.phone || '',
        dial_code: editingData.dial_code || '',
        gender: editingData.gender || '',
        note: editingData.note || '',
        date_of_birth: editingData.date_of_birth !== null ? moment(editingData.date_of_birth, 'YYYY-MM-DD').format(settings.date_format) : '',
        age: editingData.date_of_birth !== null ? AgeCalculation(editingData.date_of_birth, translate) : '',
        location: editingData.location || ''
      });
      setSelectedTherapists(profile.type === USER_GROUPS.THERAPIST ? editingData.secondary_therapists : editingData.supplementary_phc_workers);
      setOriginalSecondaryTherapists(profile.type === USER_GROUPS.THERAPIST ? editingData.secondary_therapists : editingData.supplementary_phc_workers);
      setPatientChatUserId(editingData.chat_user_id);

      setDob(editingData.date_of_birth !== null ? moment(editingData.date_of_birth, 'YYYY-MM-DD') : '');
    } else {
      resetData();
      if (profile !== undefined) {
        setFormFields({
          ...formFields,
          country_id: profile.country_id,
          clinic_id: profile.clinic_id,
          phc_service_id: profile.phc_service_id,
          clinic_identity: getClinicIdentity(profile.clinic_id, clinics),
          phc_service_identity: getPhcServiceIdentity(profile.phc_service_id, phcServices),
          therapist_identity: profile.type === USER_GROUPS.THERAPIST ? profile.identity : null,
          phc_worker_identity: profile.type === USER_GROUPS.PHC_WORKER ? profile.identity : null,
        });
      }
    }
    // eslint-disable-next-line
  }, [editId, patient, profile, phcServices]);

  useEffect(() => {
    if (formFields.clinic_id || formFields.phc_service_id) {
      if (dob) {
        if (moment(dob, settings.date_format, true).isValid() && dob.isBefore(moment())) {
          const date = moment(dob).locale('en').format(settings.date_format);
          const age = AgeCalculation(dob, translate);
          setErrorInvalidDob(false);
          setFormFields({ ...formFields, date_of_birth: date, age: age });
        } else {
          setErrorInvalidDob(true);
          setFormFields({ ...formFields, date_of_birth: '', age: '' });
        }
        setErrorDateOfBirth(false);
      } else {
        setErrorInvalidDob(false);
        setFormFields({ ...formFields, date_of_birth: '', age: '' });
      }
    }
    // eslint-disable-next-line
  }, [dob, formFields.therapist_id]);

  // Undefined when it cannot tell: the patient service checks again when saving.
  const checkPhoneExists = (phone) => {
    return therapistService.getPatientByPhoneNumber(phone, editId || '')
      .then(res => (res?.success ? res.data > 0 : undefined));
  };

  const resetData = () => {
    setErrorCountry(false);
    setErrorClinic(false);
    setErrorFirstName(false);
    setErrorLastName(false);
    setErrorGender(false);
    setErrorInvalidDob(false);
    setFormFields({
      first_name: '',
      last_name: '',
      country_id: '',
      clinic_id: '',
      phone: '',
      gender: '',
      date_of_birth: '',
      note: '',
      age: '',
      dial_code: '',
      location: ''
    });
  };

  const handleChange = e => {
    const { name, value } = e.target;
    setFormFields({ ...formFields, [name]: value });
  };

  const validateDate = (current) => {
    return current.isBefore(moment());
  };

  const handleRemovePendingSecondaryTherapist = (id, therapistId) => {
    setSelectedTherapists(selectedTherapists => _.filter(selectedTherapists, x => x !== therapistId));
    setPendingTransfers(pendingTransfers => _.filter(pendingTransfers, x => x.therapist_id !== therapistId));

    if (id) {
      dispatch(deleteTransfer(id));
    }
  };

  const handleSingleSelectChange = (key, value) => {
    setFormFields({ ...formFields, [key]: value });
  };

  const handleMultipleSelectChange = e => {
    const transformE = [];
    const priority = { invited: 1, declined: 2 };

    const values = Array.isArray(e) ? e.map(x => x.value) : [];
    // Only newly picked users become pending invites; accepted users stay in the select.
    const newIds = values.filter(id => !_.includes(originalSecondaryTherapists, id));

    if (newIds.length) {
      const filteredE = _.filter(userOptions?.data || [], item => newIds.includes(item.id));

      if (filteredE.length) {
        _.forEach(filteredE, x => transformE.push({ therapist_id: x.id, status: 'invited', first_name: x.first_name, last_name: x.last_name }));
        _.forEach(pendingTransfers, p => {
          if ('id' in p) {
            // eslint-disable-next-line no-return-assign
            _.forEach(transformE, t => t.therapist_id === p.therapist_id ? t.id = p.id : t);
          }
        });
      }
    }

    // The select shows only accepted users, so keep the pending invites and take the rest from its value.
    setSelectedTherapists(prev => _.union(
      (Array.isArray(prev) ? prev : []).filter(id => !_.includes(originalSecondaryTherapists, id)),
      values
    ));

    setPendingTransfers(prev =>
      _.chain([
        ...(Array.isArray(prev) ? prev : []),
        ...(Array.isArray(transformE) ? transformE : [])
      ])
        .sortBy(t => priority?.[t?.status] ?? 999)
        .uniqBy('therapist_id')
        .value()
    );
  };

  const handleConfirm = async () => {
    let canSave = true;

    let formValues = formFields;
    const phone = normalizePhone(formFields.phone, formFields.dial_code);
    if (!phone || phone === formFields.dial_code) {
      canSave = false;
      setErrorClass('d-block text-danger invalid-feedback');
      setErrorPhoneMessage(translate('error.phone'));
    } else {
      // Checked for the number as it is now, not as it was being typed.
      const exists = await checkPhoneExists(phone);

      if (exists === true) {
        canSave = false;
        setErrorClass('d-block text-danger invalid-feedback');
        setErrorPhoneMessage(translate('error_message.phone_exists'));
      } else {
        setErrorClass('invalid-feedback');
        canSave = true;
      }

      formValues = { ...formFields, phone };
    }

    if (formFields.first_name === '') {
      canSave = false;
      setErrorFirstName(true);
    } else {
      setErrorFirstName(false);
    }

    if (formFields.gender === '') {
      canSave = false;
      setErrorGender(true);
    } else {
      setErrorGender(false);
    }

    if (formFields.date_of_birth === '') {
      canSave = false;
      setErrorDateOfBirth(true);
    } else {
      setErrorDateOfBirth(false);
    }

    if (formFields.last_name === '') {
      canSave = false;
      setErrorLastName(true);
    } else {
      setErrorLastName(false);
    }

    if (formFields.location === '') {
      canSave = false;
      setErrorLocation(true);
    } else {
      setErrorLocation(false);
    }

    if (errorInvalidDob) {
      canSave = false;
    }

    if (canSave) {
      if (profile?.type === USER_GROUPS.THERAPIST) {
        formValues.secondary_therapists = selectedTherapists;
      } else if (profile?.type === USER_GROUPS.PHC_WORKER) {
        formValues.supplementary_phc_workers = selectedTherapists;
      }

      if (editId) {
        dispatch(updateUser(editId, formValues))
          .then(result => {
            if (result) {
              if (originalSecondaryTherapists) {
                originalSecondaryTherapists.forEach(function (therapist, index) {
                  if (!_.includes(selectedTherapists, therapist) || selectedTherapists.length === 0) {
                    const roomIds = getChatRooms(therapist, userOptions?.data || []);
                    const fIndex = roomIds.findIndex(r => r.includes(patientChatUserId));
                    if (fIndex > -1) {
                      const chatRoomId = roomIds[fIndex];
                      Rocketchat.deleteRoom(chatRoomId, authUserId, authToken);

                      if (profile.type === USER_GROUPS.THERAPIST) {
                        therapistService.deleteTherapistChatRoomById(therapist, chatRoomId);
                      } else {
                        phcWorkersDeleteChatRoom({ id: null, payload: { user_id: therapist, chat_room_id: chatRoomId } });
                      }
                      patientService.deletePatientChatRoomById(editId, chatRoomId);
                    }
                  }
                });
              }
              handleClose();
            }
          });
      } else {
        dispatch(createUser(formValues))
          .then(result => {
            if (result) {
              dispatch(getProfile());
              handleClose();
            }
          });
      }
    }
  };

  const handleFormSubmit = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleConfirm();
    }
  };

  return (
    <Dialog
      show={show}
      title={translate(editId ? 'patient.edit' : 'patient.new')}
      onCancel={handleClose}
      onConfirm={handleConfirm}
      confirmLabel={editId ? translate('common.save') : translate('common.create')}
    >
      <Form onKeyPress={(e) => handleFormSubmit(e)}>
        <Form.Group className="mb-3" controlId="formPhone">
          <label className="form-label" htmlFor="phone">{translate('common.phone')}</label>
          <span className="text-dark ms-1">*</span>
          <PhoneInput
            inputProps={{
              id: 'phone'
            }}
            countryCodeEditable={false}
            country={getCountryIsoCode().toLowerCase()}
            value={formFields.phone}
            onlyCountries={
              definedCountries.map(country => { return country.iso_code.toLowerCase(); })
            }
            onChange={(value, country) => {
              setFormFields({ ...formFields, phone: value, dial_code: country.dialCode });
              // The error is of the number saved before: it is checked again when saving.
              setErrorClass('invalid-feedback');
            }}
          />
          <Form.Control.Feedback type="invalid" class={errorClass}>
            {errorPhoneMessage}
          </Form.Control.Feedback>
        </Form.Group>
        <Row className="gx-2">
          <Form.Group className="mb-3" as={Col} controlId="formCountry">
            <Form.Label>{translate('common.country')}</Form.Label>
            <Form.Control
              disabled
              value={getCountryName(profile.country_id, countries)}
              name="country_name"
              type="text"
            />
          </Form.Group>
          <Form.Group className="mb-3" as={Col} controlId="formRegion">
            <Form.Label>{translate('common.region')}</Form.Label>
            <Form.Control
              disabled
              value={getRegionName(profile?.region_id, regions)}
              name="region_name"
              type="text"
            />
          </Form.Group>
        </Row>
        <Row className="gx-2">
          <Form.Group className="mb-3" as={Col} controlId="formProvince">
            <Form.Label>{translate('common.province')}</Form.Label>
            <Form.Control
              disabled
              value={getProvinceName(profile?.province_id, provinces)}
              name="province_name"
              type="text"
            />
          </Form.Group>

          {profile?.type === USER_GROUPS.THERAPIST && (
            <Form.Group className="mb-3" as={Col} controlId="formClinic">
              <Form.Label>{translate('common.clinic')}</Form.Label>
              <Form.Control
                disabled
                value={getClinicName(profile.clinic_id, clinics)}
                name="clinic_name"
                type="text"
              />
            </Form.Group>
          )}

          {profile?.type === USER_GROUPS.PHC_WORKER && (
            <Form.Group className="mb-3" as={Col} controlId="formPhcService">
              <Form.Label>{translate('common.phc_service')}</Form.Label>
              <Form.Control
                disabled
                value={getPhcServiceName(profile.phc_service_id, phcServices)}
                name="phc_service_name"
                type="text"
              />
            </Form.Group>
          )}
        </Row>
        <Row className="gx-2">
          <Form.Group className="mb-3" as={Col} controlId="formGender">
            <Form.Label>{translate('common.gender')}</Form.Label>
            <span className="text-dark ms-1">*</span>
            <Select
              classNamePrefix="filter"
              value={settings.genders.options.filter(option => option.value === formFields.gender)}
              getOptionLabel={option => translate('common.' + option.value)}
              options={settings.genders.options}
              placeholder={translate('placeholder.gender')}
              className={errorGender ? 'is-invalid' : ''}
              onChange={(e) => handleSingleSelectChange('gender', e.value)}
              aria-label="Gender"
            />
            <Form.Control.Feedback type="invalid">
              {translate('error.gender')}
            </Form.Control.Feedback>
          </Form.Group>
          <Form.Group className="mb-3" as={Col} controlId="formDateOfBirth">
            <label className="form-label" htmlFor="date-of-birth">{translate('common.dateOfBirth')}</label>
            <span className="text-dark ms-1">*</span>
            <Datetime
              inputProps={{
                id: 'date-of-birth',
                name: 'date_of_birth',
                autoComplete: 'off',
                className: errorInvalidDob || errorDateOfBirth ? 'form-control is-invalid' : 'form-control',
                placeholder: translate('placeholder.date_of_birth')
              }}
              dateFormat={settings.date_format}
              timeFormat={false}
              closeOnSelect={true}
              value={dob}
              onChange={(value) => setDob(value)}
              isValidDate={ validateDate }
              locale={locale}
            />
            {errorInvalidDob && (
              <Form.Control.Feedback type="invalid" className="d-block">
                {translate('error.invalid_date')}
              </Form.Control.Feedback>
            )}
            {errorDateOfBirth && !errorInvalidDob && (
              <Form.Control.Feedback type="invalid" className="d-block">
                {translate('error.date_of_birth')}
              </Form.Control.Feedback>
            )}
            <p className="mt-1">{translate('common.age')} {formFields.age}</p>
          </Form.Group>
        </Row>
        <Row className="gx-2">
          <Form.Group className="mb-3" as={Col} controlId="formLastName">
            <Form.Label>{translate('common.last_name')}</Form.Label>
            <span className="text-dark ms-1">*</span>
            <Form.Control
              name="last_name"
              onChange={handleChange}
              value={formFields.last_name}
              placeholder={translate('placeholder.last_name')}
              isInvalid={errorLastName}
              maxLength={settings.textMaxLength}
            />
            <Form.Control.Feedback type="invalid">
              {translate('error.last_name')}
            </Form.Control.Feedback>
          </Form.Group>
          <Form.Group className="mb-3" as={Col} controlId="formFirstName">
            <Form.Label>{translate('common.first_name')}</Form.Label>
            <span className="text-dark ms-1">*</span>
            <Form.Control
              name="first_name"
              onChange={handleChange}
              value={formFields.first_name}
              placeholder={translate('placeholder.first_name')}
              isInvalid={errorFirstName}
              maxLength={settings.textMaxLength}
            />
            <Form.Control.Feedback type="invalid">
              {translate('error.first_name')}
            </Form.Control.Feedback>
          </Form.Group>
        </Row>
        <Form.Group className="mb-3" controlId="formLocation">
          <Form.Label>{translate('common.location')}</Form.Label>
          <span className="text-dark ms-1">*</span>
          <Select
            classNamePrefix="filter"
            value={LOCATIONS.filter(option => option.value === formFields.location)}
            getOptionLabel={option => translate('common.' + option.key)}
            options={LOCATIONS}
            placeholder={translate('placeholder.location')}
            className={errorLocation ? 'is-invalid' : ''}
            onChange={(e) => handleSingleSelectChange('location', e.value)}
            aria-label="Location"
          />
          <Form.Control.Feedback type="invalid">
            {translate('error.location')}
          </Form.Control.Feedback>
        </Form.Group>
        {profile?.type === USER_GROUPS.PHC_WORKER && (
          <Form.Group className="mb-3" controlId="supplementary_phc_worker">
            <Form.Label>{translate('common.supplementary_phc_worker')}</Form.Label>
            <Select
              isMulti
              value={options.filter(obj => (selectedTherapists || []).includes(obj.value))}
              options={options}
              placeholder={translate('placeholder.supplementary_phc_worker')}
              className="basic-multi-select"
              classNamePrefix="select"
              onChange={handleMultipleSelectChange}
              controlShouldRenderValue={false}
              aria-label="Supplementary PHC Worker"
            />

            <div className="mt-2">
              {options.filter(obj => (selectedTherapists || []).includes(obj.value)).map(option => (
                <Chip
                  key={option.value}
                  label={option.label}
                  onDelete={() => handleMultipleSelectChange(
                    options.filter(obj => obj.value !== option.value && (selectedTherapists || []).includes(obj.value))
                  )}
                />
              ))}
            </div>

            {pendingTransfers.length > 0 && (
              <>
                <p className="mt-2 mb-2"><strong>{translate('transfer.pending_accept_decline')}</strong></p>
                {pendingTransfers.map(item => {
                  return (
                    <Chip
                      key={item.therapist_id}
                      variant={item.status === 'invited' ? 'invited' : 'danger'}
                      label={translate('common.user.full_name', { lastName: item.last_name, firstName: item.first_name })}
                      onDelete={() => handleRemovePendingSecondaryTherapist(item.id, item.therapist_id)}
                    />
                  );
                })}
              </>
            )}
          </Form.Group>
        )}

        {profile?.type === USER_GROUPS.THERAPIST && (
          <Form.Group className="mb-3" controlId="secondary-therapist">
            <Form.Label>{translate('common.secondary_therapist')}</Form.Label>
            <Select
              isMulti
              value={options.filter(obj => (selectedTherapists || []).includes(obj.value))}
              options={options}
              placeholder={translate('placeholder.therapist')}
              className="basic-multi-select"
              classNamePrefix="select"
              onChange={handleMultipleSelectChange}
              isClearable
              aria-label="Secondary therapist"
            />

            {pendingTransfers.length > 0 && (
              <>
                <p className="mt-2 mb-2"><strong>{translate('transfer.pending_accept_decline')}</strong></p>
                {pendingTransfers.map(item => {
                  return (
                    <Chip
                      key={item.therapist_id}
                      variant={item.status === 'invited' ? 'primary' : 'danger'}
                      label={translate('common.user.full_name', { lastName: item.last_name, firstName: item.first_name })}
                      onDelete={() => handleRemovePendingSecondaryTherapist(item.id, item.therapist_id)}
                    />
                  );
                })}
              </>
            )}
          </Form.Group>
        )}
        <Form.Group className="mb-3" controlId="formNote">
          <Form.Label>{translate('common.note')}</Form.Label>
          <Form.Control
            name="note"
            onChange={handleChange}
            value={formFields.note}
            placeholder={translate('placeholder.note')}
            as="textarea"
            maxLength={settings.textMaxLength}
          />
        </Form.Group>
      </Form>
    </Dialog>
  );
};

CreatePatient.propTypes = {
  show: PropTypes.bool,
  handleClose: PropTypes.func,
  editId: PropTypes.number
};

export default CreatePatient;
