import React, { useState, useEffect } from 'react';
import { Accordion, Row, Col, Form, Button } from 'react-bootstrap';
import Datetime from 'components/DateTime';
import { useSelector, useDispatch } from 'react-redux';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { getTranslate } from 'react-localize-redux';
import settings from 'settings';
import {
  createTreatmentPlan, updateTreatmentPlan,
  getTreatmentPlans, getTreatmentPlansDetail,
  resetTreatmentPlanDetailActivities
} from 'store/treatmentPlan/actions';
import moment from 'moment';

import CollapseToggle from './_Partials/collapseToggle';
import ActivitySection from './_Partials/activitySection';
import PatientInfo from 'views/Patient/Partials/patientInfo';
import TreatmentGoal from './_Partials/Goal';
import { getUsers } from '../../store/user/actions';
import Dialog from '../../components/Dialog';
import _ from 'lodash';
import * as ROUTES from '../../variables/routes';
import { getLastActivityDate } from '../../utils/treatmentPlan';
import Select from 'react-select';
import scssColors from '../../scss/custom.scss';
import { getHealthConditionGroups } from '../../store/healthConditionGroup/actions';
import { getHealthConditions } from '../../store/healthCondition/actions';

const CreateTreatmentPlan = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const localize = useSelector((state) => state.localize);
  const translate = getTranslate(localize);
  const { id, patientId } = useParams();
  const { state } = useLocation();

  const { treatmentPlans, treatmentPlansDetail } = useSelector(state => state.treatmentPlan);
  const { users } = useSelector(state => state.user);
  const patient = useSelector(state => state.patient.patient);
  const patientOptions = patientId && patient ? [patient] : users;
  const { profile } = useSelector(state => state.auth);
  const { countries } = useSelector(state => state.country);

  const healthConditionGroups = useSelector((state) => state.healthConditionGroup.healthConditionGroups);
  const healthConditions = useSelector((state) => state.healthCondition.healthConditions);
  const validateDate = (current) => {
    const yesterday = moment().subtract(1, 'day');
    return current.isAfter(yesterday);
  };
  const activity = state ? state.activity : '';
  const [formFields, setFormFields] = useState({
    name: '',
    description: '',
    patient_id: patientId,
    start_date: '',
    end_date: '',
    health_condition_group_id: '',
    health_condition_id: ''
  });
  const [weeks, setWeeks] = useState(1);
  const [startDate, setStartDate] = useState('');
  const [editingTreatmentPlan, setEditingTreatmentPlan] = useState([]);

  const [errorHealthConditionGroup, setErrorHealthConditionGroup] = useState(false);
  const [errorHealthCondition, setErrorHealthCondition] = useState(false);
  const [errorName, setErrorName] = useState(false);
  const [errorStartDate, setErrorStartDate] = useState(false);
  const [errorPatient, setErrorPatient] = useState(false);
  const [goals, setGoals] = useState([]);
  const [activities, setActivities] = useState([]);
  const [readOnly] = useState(false);
  const [show, setShow] = useState(false);
  const [presetName, setPresetName] = useState('');
  const [errorPresetName, setErrorPresetName] = useState(false);
  const [isOwnCreated, setIsOwnCreated] = useState(false);
  const [originData, setOriginData] = useState([]);
  const [originGoals, setOriginGoals] = useState([]);
  const [treatmentPlanId, setTreatmentPlanId] = useState();

  useEffect(() => {
    if (activity) {
      setActivities([activity]);
    }
  }, [activity]);

  useEffect(() => {
    dispatch(getHealthConditionGroups({ lang: profile.language_id }));
    dispatch(getHealthConditions({ lang: profile.language_id }));
  }, [dispatch, profile]);

  useEffect(() => {
    if (formFields.health_condition_group_id) {
      dispatch(getHealthConditions({ lang: profile.language_id, parent_id: formFields.health_condition_group_id }));
    }
  }, [formFields.health_condition_group_id]);

  useEffect(() => {
    if (id && countries.length && !treatmentPlans.find(treatmentPlan => treatmentPlan.id === parseInt(id))) {
      const additionalParams = patientId ? { treatment_plan_id: id } : { id, type: 'preset' };
      dispatch(getTreatmentPlans({ ...additionalParams, page_size: 99 }));
    }
  }, [id, patientId, treatmentPlans, dispatch, countries]);

  useEffect(() => {
    if (id && countries.length) {
      const additionalParams = patientId ? { treatment_plan_id: id } : { id, type: 'preset' };
      dispatch(getTreatmentPlansDetail({ lang: profile.language_id, ...additionalParams, therapist_id: profile.id }));
    }
  }, [id, patientId, profile, dispatch, countries]);

  useEffect(() => {
    if (!id && treatmentPlansDetail.activities.length > 0) {
      dispatch(resetTreatmentPlanDetailActivities());
    }
  }, [id, dispatch, treatmentPlansDetail]);

  useEffect(() => {
    if (!patientId && profile && countries.length) {
      dispatch(getUsers({ therapist_id: profile.id, page_size: 999 }));
    }
  }, [patientId, profile, dispatch, countries]);

  useEffect(() => {
    if (!isPast()) {
      const yesterday = moment().subtract(1, 'day');
      if (moment(startDate, settings.date_format, true).isValid() && startDate.isAfter(yesterday)) {
        const date = moment(startDate).locale('en').format(settings.date_format);
        setFormFields({ ...formFields, start_date: date });
      } else {
        setFormFields({ ...formFields, start_date: '' });
      }
    }
    // eslint-disable-next-line
  }, [startDate]);

  useEffect(() => {
    if (formFields.start_date) {
      setFormFields({ ...formFields, end_date: moment(formFields.start_date, settings.date_format).add(weeks, 'weeks').subtract(1, 'days').format(settings.date_format) });
    } else {
      setFormFields({ ...formFields, end_date: '' });
    }
    // eslint-disable-next-line
  }, [formFields.start_date, weeks]);

  useEffect(() => {
    const editingData = id && treatmentPlans.find(treatmentPlan => treatmentPlan.id === parseInt(id));
    if (editingData) {
      setFormFields({
        name: editingData.name,
        description: editingData.description,
        patient_id: editingData.patient_id,
        start_date: moment(editingData.start_date, settings.date_format).locale('en').format(settings.date_format),
        end_date: moment(editingData.end_date, settings.date_format).format(settings.date_format),
        health_condition_id: editingData.health_condition_id
      });
      setEditingTreatmentPlan(editingData);
      setStartDate(moment(editingData.start_date, settings.date_format));
      setGoals(editingData.goals || []);
      setWeeks(editingData.total_of_weeks);
      setIsOwnCreated(editingData.created_by === profile.id);
      setActivities(_.cloneDeep(editingData.activities) || []);
      setOriginData(_.cloneDeep(editingData.activities) || []);
      setOriginGoals(_.cloneDeep(editingData.goals || []));
      setTreatmentPlanId(editingData.id);
    } else {
      resetData();
      setIsOwnCreated(true);
    }
    // eslint-disable-next-line
  }, [id, treatmentPlans, profile]);

  useEffect(() => {
    if (healthConditions.length && formFields.health_condition_id && !formFields.health_condition_group_id) {
      const condition = healthConditions.find(item => item.id === formFields.health_condition_id);
      if (condition) {
        setFormFields({ ...formFields, health_condition_group_id: condition.parent_id });
      }
    }
  }, [healthConditions, formFields.health_condition_group_id, formFields.health_condition_id]);

  const resetData = () => {
    setErrorName(false);
    setErrorStartDate(false);
    setFormFields({
      name: '',
      description: '',
      patient_id: patientId,
      start_date: '',
      end_date: '',
      health_condition_group_id: '',
      health_condition_id: ''
    });
  };

  const handleChange = e => {
    const { name, value } = e.target;
    setFormFields({ ...formFields, [name]: value });
  };

  const handleSingleSelectChange = (key, value) => {
    if (key === 'health_condition_group_id') {
      setFormFields({ ...formFields, [key]: value, health_condition_id: '' });
    } else {
      setFormFields({ ...formFields, [key]: value });
    }
  };

  const handleSaveAsPreset = () => {
    let canSave = true;
    setErrorPatient(false);
    setErrorHealthConditionGroup(false);
    setErrorHealthCondition(false);
    setErrorStartDate(false);

    if (presetName === '') {
      canSave = false;
      setErrorPresetName(true);
    } else {
      setErrorPresetName(false);
    }

    if (canSave) {
      if (id) {
        dispatch(updateTreatmentPlan(id, {
          name: presetName,
          goals,
          activities,
          total_of_weeks: weeks,
          type: 'preset'
        }))
          .then(result => {
            if (result && !patientId) {
              navigate(ROUTES.LIBRARY_PRESET_TREATMENT);
            }
          });
      } else {
        dispatch(createTreatmentPlan({
          name: presetName,
          goals,
          activities,
          total_of_weeks: weeks,
          type: 'preset'
        })).then(result => {
          if (result && !patientId) {
            navigate(ROUTES.LIBRARY_PRESET_TREATMENT);
          }
        });
      }
      setShow(false);
    }
  };

  const handleAssign = () => {
    let canSave = true;

    if (formFields.name === '') {
      canSave = false;
      setErrorName(true);
    } else {
      setErrorName(false);
    }

    if (!formFields.patient_id) {
      canSave = false;
      setErrorPatient(true);
    } else {
      setErrorPatient(false);
    }

    if (!formFields.health_condition_group_id) {
      canSave = false;
      setErrorHealthConditionGroup(true);
    } else {
      setErrorHealthConditionGroup(false);
    }

    if (!formFields.health_condition_id) {
      canSave = false;
      setErrorHealthCondition(true);
    } else {
      setErrorHealthCondition(false);
    }

    if (formFields.start_date === '' || !moment(formFields.start_date, settings.date_format).isValid()) {
      canSave = false;
      setErrorStartDate(true);
    } else {
      setErrorStartDate(false);
    }

    if (canSave) {
      formFields.end_date = getLastActivityDate(formFields.start_date, activities);

      if (id && patientId) {
        dispatch(updateTreatmentPlan(id, {
          ...formFields,
          total_of_weeks: weeks,
          type: 'normal',
          goals,
          activities,
          therapist_id: profile.id
        }))
          .then(result => {
            if (result) {
              navigate(ROUTES.VIEW_TREATMENT_PLAN_DETAIL.replace(':patientId', patientId).replace(':id', id));
            }
          });
      } else {
        dispatch(createTreatmentPlan({
          ...formFields,
          total_of_weeks: weeks,
          type: 'normal',
          goals,
          activities,
          therapist_id: profile.id
        }))
          .then(result => {
            if (result && !patientId) {
              navigate(ROUTES.VIEW_PATIENT_DETAIL.replace(':patientId', formFields.patient_id));
            } else if (result && (patientId || activity)) {
              navigate(ROUTES.VIEW_PATIENT_DETAIL.replace(':patientId', patientId));
            }
          });
      }
    }
  };

  const handleCancel = () => {
    if (patientId && id) {
      navigate(ROUTES.VIEW_TREATMENT_PLAN_DETAIL.replace(':patientId', patientId).replace(':id', id));
    } else if (patientId) {
      navigate(ROUTES.VIEW_PATIENT_DETAIL.replace(':patientId', patientId));
    } else {
      navigate(ROUTES.LIBRARY);
    }
  };

  const isPast = () => {
    return moment().diff(moment(editingTreatmentPlan.start_date, settings.date_format), 'days', true) >= 0;
  };

  const handleShowPresetDialog = () => {
    setShow(true);
  };

  const handleClosePresetDialog = () => {
    setShow(false);
  };

  const customSelectStyles = {
    option: (provided) => ({
      ...provided,
      color: 'black',
      backgroundColor: 'white',
      '&:hover': {
        backgroundColor: scssColors.infoLight
      }
    })
  };

  const handlePresetFormSubmit = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSaveAsPreset();
    }
  };

  const handleAssignFormSubmit = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleAssign();
    }
  };

  return (
    <>
      {patientId && (
        <div className="top-content mb-4">
          <PatientInfo id={patientId} translate={translate} />
        </div>
      )}
      <div className="d-flex mb-4">
        <h4>{translate(`${patientId || activity ? 'treatment_plan.treatment_planning' : 'treatment_plan.preset'}`)}</h4>
        <Button
          aria-label="Cancel"
          className="ms-auto"
          variant="outline-primary"
          onClick={handleCancel}
        >
          {translate('common.cancel')}
        </Button>
        {(!id || !patientId) && (
          <Button
            aria-label="Save preset"
            className="ms-2"
            variant="primary"
            onClick={handleShowPresetDialog}
          >
            {translate(`${patientId || activity ? 'treatment_plan.save_as_preset' : 'common.save'}`)}
          </Button>
        )}
        <Button
          aria-label="Save"
          className="ms-2"
          variant="primary"
          onClick={handleAssign}
        >
          {translate(id && patientId ? 'common.save' : 'common.assign')}
        </Button>
      </div>
      <Form onKeyPress={(e) => handleAssignFormSubmit(e)}>
        <Accordion defaultActiveKey="0">
          <Accordion.Collapse eventKey="0">
            <>
              <Row>
                <Col md={12}>
                  <Form.Group className="mb-3">
                    <Form.Label>{translate('treatment_plan.patient')}</Form.Label>
                    <span className="text-dark ms-1">*</span>
                    <Select
                      isDisabled={patientId}
                      classNamePrefix="filter"
                      value={patientOptions.filter(option => option.id === parseInt(formFields.patient_id))}
                      getOptionLabel={option => `${option.last_name} ${option.first_name}`}
                      options={patientOptions}
                      onChange={(e) => handleSingleSelectChange('patient_id', e.id)}
                      styles={customSelectStyles}
                      aria-label="Patient"
                    />
                    {errorPatient && (
                      <Form.Control.Feedback type="invalid" className="d-block">
                        {translate('error_message.treatment_plan_patient_required')}
                      </Form.Control.Feedback>
                    )}
                  </Form.Group>
                </Col>
                <Col md={4}>
                  <Form.Group className="mb-3">
                    <Form.Label>{translate('treatment_plan.health_condition_group')}</Form.Label>
                    <span className="text-dark ms-1">*</span>
                    <Select
                      placeholder={translate('placeholder.health_condition_group')}
                      classNamePrefix="filter"
                      className={errorHealthConditionGroup ? 'is-invalid' : ''}
                      value={healthConditionGroups.filter(option => option.id === parseInt(formFields.health_condition_group_id))}
                      getOptionLabel={option => `${option.title}`}
                      options={[
                        { id: '', title: translate('placeholder.health_condition_group') },
                        ...healthConditionGroups
                      ]}
                      onChange={(e) => handleSingleSelectChange('health_condition_group_id', e.id)}
                      styles={customSelectStyles}
                      aria-label={translate('treatment_plan.health_condition_group')}
                    />
                    <Form.Control.Feedback type="invalid">
                      {translate('error.treatment_plan.health_condition_group')}
                    </Form.Control.Feedback>
                  </Form.Group>
                </Col>
                <Col md={4}>
                  <Form.Group className="mb-3">
                    <Form.Label>{translate('treatment_plan.health_condition')}</Form.Label>
                    <span className="text-dark ms-1">*</span>
                    <Select
                      isDisabled={!formFields.health_condition_group_id}
                      placeholder={translate('placeholder.health_condition')}
                      classNamePrefix="filter"
                      className={errorHealthCondition ? 'is-invalid' : ''}
                      value={healthConditions.filter(option => option.id === parseInt(formFields.health_condition_id))}
                      getOptionLabel={option => `${option.title}`}
                      options={[
                        { id: '', title: translate('placeholder.health_condition') },
                        ...healthConditions
                      ]}
                      onChange={(e) => handleSingleSelectChange('health_condition_id', e.id)}
                      styles={customSelectStyles}
                      aria-label={translate('treatment_plan.health_condition')}
                    />
                    <Form.Control.Feedback type="invalid">
                      {translate('error.treatment_plan.health_condition')}
                    </Form.Control.Feedback>
                  </Form.Group>
                </Col>
                <Col md={4}>
                  <Form.Group className="mb-3" controlId="formTreatmentName">
                    <Form.Label>{translate('treatment_plan.name')}</Form.Label>
                    <span className="text-dark ms-1">*</span>
                    <Form.Control
                      type="text"
                      name="name"
                      maxLength={255}
                      value={formFields.name}
                      placeholder={translate('placeholder.treatment_plan.name')}
                      onChange={handleChange}
                      isInvalid={errorName}
                      disabled={!isOwnCreated}
                    />
                    <Form.Control.Feedback type="invalid">
                      {translate('error.treatment_plan.name')}
                    </Form.Control.Feedback>
                  </Form.Group>
                </Col>
              </Row>
              <Row>
                <Col md={12}>
                  <Form.Group className="mb-3" controlId="formDescription">
                    <Form.Label>{translate('treatment_plan.description')}</Form.Label>
                    <Form.Control
                      as="textarea"
                      name="description"
                      maxLength={255}
                      rows={3}
                      value={formFields.description}
                      placeholder={translate('placeholder.description')}
                      onChange={handleChange}
                      disabled={!isOwnCreated}
                    />
                  </Form.Group>
                </Col>
                <Col md={12} className="text-center">
                  <TreatmentGoal goals={goals} setGoals={setGoals} readOnly={readOnly} isOwnCreated={isOwnCreated} originGoals={originGoals} />
                </Col>
              </Row>
            </>
          </Accordion.Collapse>
          <CollapseToggle eventKey="0" />
        </Accordion>
        <div className="treatment-plan-date">
          <Row>
            <Col md={4}>
              <Form.Group className="mb-3">
                <label className="form-label" htmlFor="start-date">{translate('common.start_date')}</label>
                <span className="text-dark ms-1">*</span>
                <Datetime
                  inputProps={{
                    id: 'start-date',
                    name: 'start_date',
                    autoComplete: 'off',
                    className: errorStartDate ? 'form-control is-invalid' : 'form-control',
                    placeholder: translate('placeholder.start_date'),
                    disabled: (id && isPast()) || !isOwnCreated
                  }}
                  dateFormat={settings.date_format}
                  timeFormat={false}
                  closeOnSelect={true}
                  value={formFields.start_date}
                  onChange={(value) => setStartDate(value)}
                  isValidDate={ validateDate }
                />
                {errorStartDate && (
                  <Form.Control.Feedback type="invalid" className="d-block">
                    {translate('error.start_date')}
                  </Form.Control.Feedback>
                )}
              </Form.Group>
            </Col>
          </Row>
        </div>
      </Form>
      <ActivitySection isOwnCreated={isOwnCreated} weeks={weeks} setWeeks={setWeeks} startDate={formFields.start_date} activities={activities} setActivities={setActivities} readOnly={readOnly} originData={originData} treatmentPlanId={treatmentPlanId} />
      {show &&
        <Dialog
          show={show}
          title={translate('treatment_plan.save_as_preset_title')}
          onCancel={handleClosePresetDialog}
          onConfirm={handleSaveAsPreset}
          confirmLabel={translate('common.save')}
        >
          <Form onKeyPress={(e) => handlePresetFormSubmit(e)}>
            <Row className="gx-2">
              <Col>
                <Form.Group className="mb-3">
                  <Form.Label>{translate('treatment_plan.preset.name')}</Form.Label>
                  <span className="text-dark ms-1">*</span>
                  <Form.Control
                    type="text"
                    name="preset_name"
                    maxLength={255}
                    value={presetName}
                    placeholder={translate('placeholder.treatment_plan.name')}
                    onChange={(e) => setPresetName(e.target.value)}
                    isInvalid={errorPresetName}
                  />
                  <Form.Control.Feedback type="invalid">
                    {translate('error.treatment_plan.name')}
                  </Form.Control.Feedback>
                </Form.Group>
              </Col>
            </Row>
          </Form>
        </Dialog>
      }
    </>
  );
};

export default CreateTreatmentPlan;
