import React, { useEffect, useState } from 'react';
import { getTranslate } from 'react-localize-redux';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { BiEdit } from 'react-icons/bi';
import { FaDownload } from 'react-icons/fa';
import { Button, Dropdown, DropdownButton, OverlayTrigger, Tab, Tabs, Tooltip } from 'react-bootstrap';
import moment from 'moment/moment';
import _ from 'lodash';

import * as ROUTES from 'variables/routes';
import PatientInfo from 'views/Patient/Partials/patientInfo';
import {
  deleteTreatmentPlans,
  downloadTreatmentPlan, getPresetTreatmentPlans,
  getTreatmentPlans,
  getTreatmentPlansDetail
} from '../../store/treatmentPlan/actions';
import settings from 'settings';
import { TAB } from 'variables/treatmentPlan';
import EllipsisText from 'react-ellipsis-text';
import QuestionnaireTab from './TabContents/questionnaireTab';
import ActivitySection from './_Partials/activitySection';
import AdherenceTab from './TabContents/adherenceTab';
import { renderStatusBadge } from '../../utils/treatmentPlan';
import GoalTrackingTab from './TabContents/goalTrakingTab';
import Dialog from 'components/Dialog';
import AssignPatient from '../Library/PresetTreatment/assignPatient';

const ViewTreatmentPlan = () => {
  const navigate = useNavigate();
  const localize = useSelector((state) => state.localize);
  const translate = getTranslate(localize);
  const dispatch = useDispatch();
  const { id, patientId } = useParams();
  const { profile } = useSelector((state) => state.auth);
  const { countries } = useSelector((state) => state.country);
  const { treatmentPlans, presetTreatmentPlans } = useSelector(state => state.treatmentPlan);
  const [treatmentPlansDetail, setTreatmentPlansDetail] = useState({});
  const [formFields, setFormFields] = useState({
    name: '',
    description: '',
    patient_id: patientId,
    start_date: '',
    end_date: '',
    patient_name: '',
    status: '',
  });
  const [weeks, setWeeks] = useState(1);
  const [activities, setActivities] = useState([]);
  const [startDate, setStartDate] = useState('');
  const [readOnly] = useState(true);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [showAssignDialog, setShowAssignDialog] = useState(false);

  useEffect(() => {
    if (id && profile && countries.length) {
      const additionalParams = patientId ? { treatment_plan_id: id } : { id, type: 'preset' };
      dispatch(getTreatmentPlansDetail({ lang: profile.language_id, ...additionalParams, therapist_id: profile.id }));
    }
  }, [id, patientId, dispatch, profile, countries]);

  useEffect(() => {
    if (id && patientId && countries.length) {
      if (treatmentPlans.length) {
        const treatmentPlan = _.find(treatmentPlans, { id: parseInt(id) }) || {};
        setTreatmentPlansDetail(treatmentPlan);
      } else {
        dispatch(getTreatmentPlans({ treatment_plan_id: id, page_size: 99 }));
      }
    } else if (id && countries.length) {
      if (presetTreatmentPlans.length) {
        const treatmentPlan = _.find(presetTreatmentPlans, { id: parseInt(id) }) || {};
        setTreatmentPlansDetail(treatmentPlan);
      } else {
        dispatch(getPresetTreatmentPlans({ id, type: 'preset', page_size: 99 }));
      }
    }
  }, [id, patientId, dispatch, treatmentPlans, presetTreatmentPlans, countries]);

  useEffect(() => {
    if (id && !_.isEmpty(treatmentPlansDetail)) {
      setFormFields({
        name: treatmentPlansDetail.name,
        description: treatmentPlansDetail.description || '',
        patient_id: treatmentPlansDetail.patient_id,
        start_date: moment(treatmentPlansDetail.start_date, settings.date_format).locale('en').format(settings.date_format),
        end_date: moment(treatmentPlansDetail.end_date, settings.date_format).locale('en').format(settings.date_format),
        status: treatmentPlansDetail.status,
      });
      setWeeks(treatmentPlansDetail.total_of_weeks);
      setActivities(treatmentPlansDetail.activities);
      setStartDate(moment(treatmentPlansDetail.start_date, settings.date_format).format(settings.date_format));
    }
  }, [id, treatmentPlansDetail]);

  const handleDelete = () => {
    setShowDeleteDialog(true);
  };

  const handleDeleteDialogClose = () => {
    setShowDeleteDialog(false);
  };

  const handleDeleteDialogConfirm = () => {
    dispatch(deleteTreatmentPlans(id)).then(result => {
      if (result) {
        navigate(ROUTES.LIBRARY_PRESET_TREATMENT);
      }
    });
  };

  const handleOnClick = () => {
    navigate(ROUTES.TREATMENT_PLAN_EDIT.replace(':patientId', patientId).replace(':id', id));
  };

  const handleDownload = () => {
    setDownloading(true);
    dispatch(downloadTreatmentPlan(id, formFields.name)).then(() => setDownloading(false));
  };

  const handleAssign = () => {
    setShowAssignDialog(true);
  };

  const handleCloseAssignDialog = () => {
    setShowAssignDialog(false);
  };

  return (
    <>
      {patientId && (
        <div className="top-content mb-4">
          <PatientInfo id={patientId} translate={translate} breadcrumb={translate('treatment_plan.patient_detail')}/>
        </div>
      )}
      <div>
        <div className="d-flex align-items-start">
          <h4 className="treatment-plan-title text-break me-2">{`${formFields.name}`}</h4>
          <span className="me-2 flex-shrink-0">
            {renderStatusBadge(treatmentPlansDetail)}
          </span>

          {patientId ? (
            <>
              <Button
                className="ms-auto text-nowrap flex-shrink-0"
                variant="outline-primary"
                as={Link}
                to={ROUTES.VIEW_PATIENT_DETAIL.replace(':patientId', patientId)}
              >
                &lt; {translate('treatment_plan.back_to_list')}
              </Button>
              <Button
                className="ms-2 text-nowrap flex-shrink-0"
                variant="outline-primary"
                onClick={handleDownload}
                disabled={downloading}
              >
                <FaDownload size={14} className="me-1"/>
                {translate('common.download')}
              </Button>
              <Button
                className="ms-2 text-nowrap flex-shrink-0"
                variant="primary"
                as={Button}
                onClick={handleOnClick}
              >
                <BiEdit className="me-1"/>
                {translate('treatment_plan.edit')}
              </Button>
            </>
          ) : (
            <>
              <Button
                className="ms-auto me-2 text-nowrap flex-shrink-0"
                variant="outline-primary"
                as={Link}
                to={ROUTES.LIBRARY_PRESET_TREATMENT}
              >
                &lt; {translate('treatment_plan.back_to_preset_list')}
              </Button>
              <Button
                className="me-2 text-nowrap flex-shrink-0"
                variant="outline-primary"
                onClick={handleAssign}
              >
                {translate('common.assign')}
              </Button>
              <DropdownButton className="flex-shrink-0" align="end" variant="primary" title={translate('common.action')}>
                <Dropdown.Item as={Link} to={ROUTES.LIBRARY_TREATMENT_PLAN_EDIT.replace(':id', id)}>
                  {translate('common.edit')}
                </Dropdown.Item>
                <Dropdown.Item onClick={handleDelete}>{translate('common.delete')}</Dropdown.Item>
              </DropdownButton>
            </>
          )}
        </div>
        {patientId && (
          <div className="patient-info">
            <span className="me-4">
              <strong>{translate('common.description')}:</strong>&nbsp;
              <OverlayTrigger
                overlay={<Tooltip id="button-tooltip-2">{formFields.description}</Tooltip>}
              >
                <span className="card-title">
                  <EllipsisText text={formFields.description} length={settings.noteMaxLength}/>
                </span>
              </OverlayTrigger>
            </span>
            <span className="me-4"><strong>{translate('common.start_date')}:</strong> {formFields.start_date}</span>
            <span className="me-4"><strong>{translate('common.end_date')}:</strong> {formFields.end_date ? formFields.end_date : formFields.start_date}</span>
          </div>
        )}
      </div>

      <Tabs mountOnEnter className="mt-4">
        <Tab eventKey={TAB.activities} title={translate('treatment_plan.activities_tab')}>
          <ActivitySection weeks={weeks} setWeeks={setWeeks} startDate={startDate} activities={activities} readOnly={readOnly} treatmentPlanId={parseInt(id)}/>
        </Tab>
        {patientId &&
          <Tab eventKey={TAB.adherence} title={translate('treatment_plan.adherence_tab')}>
            <AdherenceTab startDate={treatmentPlansDetail.start_date} endDate={treatmentPlansDetail.end_date}/>
          </Tab>
        }
        {patientId &&
          <Tab eventKey={TAB.questionnaires} title={translate('treatment_plan.questionnaires_tab')}>
            <QuestionnaireTab/>
          </Tab>
        }
        {patientId &&
          <Tab eventKey={TAB.goal_tracking} title={translate('treatment_plan.goal_tracking_tab')}>
            <GoalTrackingTab/>
          </Tab>
        }
      </Tabs>

      <Dialog
        show={showDeleteDialog}
        title={translate('treatment_plan.preset.delete_confirmation_title')}
        cancelLabel={translate('common.no')}
        onCancel={handleDeleteDialogClose}
        confirmLabel={translate('common.yes')}
        onConfirm={handleDeleteDialogConfirm}
      >
        <p>{translate('common.delete_confirmation_message')}</p>
      </Dialog>

      {showAssignDialog && (
        <AssignPatient
          handleClose={handleCloseAssignDialog}
          show={showAssignDialog}
          weeks={weeks}
          activities={activities}
        />
      )}
    </>
  );
};

export default ViewTreatmentPlan;
