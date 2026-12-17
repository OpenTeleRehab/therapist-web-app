import React, { useState, useEffect, useContext, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Badge, Button, Nav, Tab } from 'react-bootstrap';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { BsPlus, BsChatDotsFill } from 'react-icons/bs';
import { RiCalendar2Line } from 'react-icons/ri';
import PropTypes from 'prop-types';
import moment from 'moment/moment';
import _ from 'lodash';

import * as ROUTES from 'variables/routes';
import CreatePatient from './create';
import { getUsers } from 'store/user/actions';
import CustomTable from 'components/Table';
import AgeCalculation from 'utils/age';
import { renderStatusBadge } from 'utils/treatmentPlan';
import { getTranslate } from 'react-localize-redux';
import settings from 'settings';
import { getChatRooms, selectRoom } from '../../store/rocketchat/actions';
import { getTherapistsByClinic } from 'store/therapist/actions';
import customColorScheme from '../../utils/customColorScheme';
import { loadMessagesInRoom } from '../../utils/rocketchat';
import { showErrorNotification } from '../../store/notification/actions';
import RocketchatContext from '../../context/RocketchatContext';
import { getTransfers } from '../../store/transfer/actions';
import { getNextAppointment } from '../../utils/appointment';
import queryString from 'query-string';
import Transfer from './Transfer';
import ActivityCompletionProgress from './Partials/activityCompletionProgress';
import PainThresholdAlert from './Partials/painThresholdAlert';
import NotificationButton, { toCount } from './Partials/notificationButton';
import PatientReferralList from './PatientReferral';
import { USER_GROUPS, USER_ROLES } from 'variables/user';
import { useOne } from 'hooks/useOne';
import { END_POINTS } from 'variables/endPoint';
import { renderLeadAndSupplementPhcWorkers } from 'utils/phcWorker';
import { useKeycloak } from '@react-keycloak/web';
import { renderLeadAndSupplementTherapists } from 'utils/therapist';
import { REFERRAL_STATUS, TRANSFER_STATUS } from '../../variables/patient';
import { ACTIVITY_COMPLETION_EVENT, APPOINTMENT_EVENT, listenToPushNotifications } from 'utils/pushNotifications';

const VIEW_PATIENT = 'patient';
const VIEW_TRANSFER = 'transfer';
const VIEW_REFERRAL = 'referral';

const Patient = () => {
  const dispatch = useDispatch();
  const { search } = useLocation();
  const { keycloak } = useKeycloak();
  const [view, setView] = useState(VIEW_PATIENT);
  const [show, setShow] = useState(false);
  const { users, loading } = useSelector(state => state.user);
  const { profile } = useSelector((state) => state.auth);
  const { countries } = useSelector((state) => state.country);
  const { transfers } = useSelector(state => state.transfer);
  const therapist = useSelector(state => state.auth.profile);
  const localize = useSelector((state) => state.localize);
  const { authToken, chatRooms } = useSelector(state => state.rocketchat);
  const { colorScheme } = useSelector(state => state.colorScheme);

  const chatSocket = useContext(RocketchatContext);
  const translate = getTranslate(localize);
  const navigate = useNavigate();
  const pendingTransfers = transfers.filter(item => item.to_therapist_id === profile.id && item.status === 'invited');
  const { data: referralAssignmentCount } = useOne(END_POINTS.PATIENT_REFERRAL_ASSIGNMENT_COUNT, null, { enabled: profile?.type === USER_GROUPS.THERAPIST });

  const columns = [
    { name: 'identity', title: translate('common.id') },
    { name: 'last_name', title: translate('common.last_name'), width: 50 },
    { name: 'first_name', title: translate('common.first_name'), width: 50 },
    { name: 'date_of_birth', title: translate('common.date_of_birth') },
    { name: 'age', title: translate('common.age') },
    { name: 'ongoing_treatment_plan', title: translate('common.ongoing_treatment_plan') },
    { name: 'treatment_status', title: translate('common.ongoing_treatment_status') },
    { name: 'next_appointment', title: translate('common.next_appointment') },
    { name: 'secondary_therapist', title: translate('common.secondary_primary_therapist') },
    { name: 'supplementary_phc_worker', title: translate('common.lead_supplementary_phc_worker') },
    { name: 'health_condition_groups', title: translate('common.health_condition_group') },
    { name: 'health_conditions', title: translate('common.health_condition') },
    { name: 'notification', title: translate('common.notification') },
    { name: 'transfer', title: translate('common.transfer') },

    ...(profile.type === USER_GROUPS.PHC_WORKER
      ? [{ name: 'referral_status', title: translate('patient.referral') }]
      : []),
    ...(profile.type === USER_GROUPS.THERAPIST
      ? [{ name: 'referred_by', title: translate('referral.referred_by') }]
      : []),
  ];

  const defaultHiddenColumnNames = [
    'age',
    'ongoing_treatment_plan',
    'ongoing_treatment_status',
    'next_appointment',
    'supplementary_phc_worker',
    'referred_by',
  ];

  const columnExtensions = [
    { columnName: 'identity', width: 200 },
    { columnName: 'last_name', wordWrapEnabled: true },
    { columnName: 'first_name', wordWrapEnabled: true },
    { columnName: 'ongoing_treatment_plan', wordWrapEnabled: true },
    { columnName: 'treatment_status', wordWrapEnabled: true },
    { columnName: 'secondary_therapist', wordWrapEnabled: true, width: 300 },
    { columnName: 'supplementary_phc_worker', wordWrapEnabled: true, width: 330 },
    { columnName: 'health_condition_groups', wordWrapEnabled: true, width: 220 },
    { columnName: 'health_conditions', wordWrapEnabled: true, width: 200 },
    { columnName: 'transfer', wordWrapEnabled: true, width: 150 },
    { columnName: 'notification', wordWrapEnabled: true, width: 280 }
  ];

  const [pageSize, setPageSize] = useState(60);
  const [currentPage, setCurrentPage] = useState(0);
  const [searchValue, setSearchValue] = useState('');
  const [filters, setFilters] = useState([]);

  // The list's last request, which a patient's completed activities repeat (the completion progress)
  const latestUsersParams = useRef(null);
  useEffect(() => {
    setCurrentPage(0);
  }, [pageSize, searchValue, filters]);

  useEffect(() => {
    let reloadTimer;

    const unsubscribe = listenToPushNotifications(data => {
      const reloadsList = [ACTIVITY_COMPLETION_EVENT, APPOINTMENT_EVENT].includes(data.event_type);

      if (reloadsList && latestUsersParams.current) {
        // Once for pushes that come together
        clearTimeout(reloadTimer);
        reloadTimer = setTimeout(() => dispatch(getUsers(latestUsersParams.current)), 1000);
      }
    });

    return () => {
      clearTimeout(reloadTimer);
      unsubscribe();
    };
  }, [dispatch]);

  useEffect(() => {
    if (profile !== undefined && countries.length && search === '') {
      const params = {
        therapist_id: profile.type === USER_GROUPS.THERAPIST ? profile.id : null,
        filters,
        search_value: searchValue,
        page_size: pageSize,
        page: currentPage + 1
      };
      latestUsersParams.current = params;
      dispatch(getUsers(params));
      if (profile.type === USER_GROUPS.THERAPIST) {
        dispatch(getTherapistsByClinic(profile.clinic_id));
      }
    }
  }, [search, currentPage, pageSize, searchValue, filters, dispatch, profile, countries]);

  useEffect(() => {
    if (authToken && therapist && therapist.chat_user_id && therapist.chat_rooms.length && countries.length) {
      dispatch(getChatRooms());
    }
  }, [dispatch, authToken, therapist, countries]);

  useEffect(() => {
    dispatch(getTransfers());
  }, [dispatch]);

  useEffect(() => {
    if (queryString.parse(search).tab === VIEW_TRANSFER) {
      setView(VIEW_TRANSFER);
    } else if (queryString.parse(search).tab === VIEW_REFERRAL) {
      setView(VIEW_REFERRAL);
    } else {
      setView(VIEW_PATIENT);
    }
  }, [search]);

  const handleRowClick = (row) => {
    navigate(ROUTES.VIEW_PATIENT_DETAIL.replace(':patientId', row.id));
  };

  const handleSelectRoomToCall = (event, patient) => {
    event.stopPropagation();

    const findIndex = chatRooms.findIndex(r => r.u._id === patient.chat_user_id);

    if (findIndex !== -1 && patient.enabled) {
      dispatch(selectRoom(chatRooms[findIndex]));
      loadMessagesInRoom(chatSocket, chatRooms[findIndex].rid, therapist.id);
      navigate(ROUTES.CHAT_OR_CALL);
    } else {
      dispatch(showErrorNotification('chat_or_call', 'error_message.chat_nonactivated'));
    }
  };

  const handleNavigateAppointment = (event, patient) => {
    event.stopPropagation();

    navigate(`${ROUTES.APPOINTMENT}?patient_id=${patient.id}`);
  };

  const handleClose = () => {
    setShow(false);
  };

  const handleShow = () => setShow(true);

  return (
    <>
      <Tab.Container mountOnEnter unmountOnExit activeKey={view}>
        <Nav variant="tabs" className="mb-3">
          <Nav.Item>
            <Nav.Link as={Link} to={ROUTES.PATIENT} eventKey={VIEW_PATIENT}>
              {translate('patient.list')}
            </Nav.Link>
          </Nav.Item>
          {keycloak.hasRealmRole(USER_ROLES.MANAGE_PATIENT_REFERRAL_ASSIGNMENT) && (
            <Nav.Item>
              <Nav.Link as={Link} to={ROUTES.PATIENT_REFERRAL} eventKey={VIEW_REFERRAL}>
                {translate('referral.list')} <Badge className="ms-1" bg="danger">  {referralAssignmentCount ?? 0}</Badge>
              </Nav.Link>
            </Nav.Item>
          )}
          <Nav.Item>
            <Nav.Link as={Link} to={ROUTES.PATIENT_TRANSFER} eventKey={VIEW_TRANSFER}>
              {translate('transfer.list')} <Badge className="ms-1" bg="danger">{ pendingTransfers.length }</Badge>
            </Nav.Link>
          </Nav.Item>
        </Nav>

        <Tab.Content>
          <Tab.Pane eventKey={VIEW_PATIENT}>
            <div className="d-flex justify-content-end align-items-center mb-3">
              <div className="btn-toolbar gap-3">
                <Button className="ms-3" variant="primary" onClick={handleShow}>
                  <BsPlus className="me-1"/>
                  {translate('patient.new')}
                </Button>
              </div>
              {show && <CreatePatient handleClose={handleClose} show={show} />}
            </div>
            <CustomTable
              loading={loading}
              pageSize={pageSize}
              setPageSize={setPageSize}
              currentPage={currentPage}
              setCurrentPage={setCurrentPage}
              setSearchValue={setSearchValue}
              setFilters={setFilters}
              filters={filters}
              columns={columns}
              columnExtensions={columnExtensions}
              defaultHiddenColumnNames={defaultHiddenColumnNames}
              onRowClick={handleRowClick}
              hover="hover-primary"
              rows={users.map(user => {
                const transfer = transfers.find(item => item.patient_id === user.id && item.therapist_type === 'lead');
                const room = chatRooms.find(r => r.u._id === user.chat_user_id);
                const unread = toCount(room?.unread);
                const appointmentCount = toCount(user.invited_appointment_count) + toCount(user.unread_appointment_count);

                const notification = (
                  <div className="notify-lists d-flex align-items-center">
                    <div className="notify-list-item me-2">
                      <ActivityCompletionProgress percent={user.completed_percent} translate={translate}/>
                    </div>
                    {user.total_pain_threshold > 0 && (
                      <div className="notify-list-item me-2">
                        <PainThresholdAlert count={user.total_pain_threshold} translate={translate}/>
                      </div>
                    )}
                    {unread > 0 && (
                      <div className="notify-list-item me-2">
                        <NotificationButton
                          icon={BsChatDotsFill}
                          count={unread}
                          label={translate('patient.unread_messages', { count: unread })}
                          onClick={(event) => handleSelectRoomToCall(event, user)}
                        />
                      </div>
                    )}
                    {appointmentCount > 0 && (
                      <div className="notify-list-item">
                        <NotificationButton
                          icon={RiCalendar2Line}
                          count={appointmentCount}
                          label={translate('patient.appointment_updates', { count: appointmentCount })}
                          onClick={(event) => handleNavigateAppointment(event, user)}
                        />
                      </div>
                    )}
                  </div>
                );

                return {
                  id: user.id,
                  identity: user.identity,
                  last_name: user.last_name,
                  first_name: user.first_name,
                  email: user.email,
                  date_of_birth: user.date_of_birth !== null ? moment(user.date_of_birth, 'YYYY-MM-DD').locale('en').format(settings.date_format) : '',
                  age: user.date_of_birth !== null ? AgeCalculation(user.date_of_birth, translate) : '',
                  ongoing_treatment_plan: user.ongoingTreatmentPlan.length ? user.ongoingTreatmentPlan[0].name : user.upcomingTreatmentPlan ? user.upcomingTreatmentPlan.name : '',
                  treatment_status: renderStatusBadge(user.ongoingTreatmentPlan.length ? user.ongoingTreatmentPlan[0] : user.lastTreatmentPlan),
                  next_appointment: getNextAppointment(user.next_appointment),
                  secondary_therapist: <span>{renderLeadAndSupplementTherapists(profile.id, user.lead_and_supplementary_therapists ?? [], translate)}</span>,
                  supplementary_phc_worker: <span>{renderLeadAndSupplementPhcWorkers(profile.id, user.lead_and_supplementary_phc_workers ?? [], translate)}</span>,
                  health_condition_groups: user.healthConditionGroups,
                  health_conditions: user.healthConditions,
                  notification,
                  transfer: transfer && transfer.from_therapist_id === therapist.id && <Badge pill bg={TRANSFER_STATUS[transfer.status?.toUpperCase()]}>{translate(`transfer.status.${transfer.status}`)}</Badge>,
                  referred_by: user.referred_by,
                  referral_status: user.referral_status && <Badge pill bg={REFERRAL_STATUS[user.referral_status?.toUpperCase()]}>{translate(`referral.status.${user.referral_status}`)}</Badge>
                };
              })}
            />
          </Tab.Pane>
          <Tab.Pane eventKey={VIEW_TRANSFER}>
            <Transfer/>
          </Tab.Pane>
          <Tab.Pane eventKey={VIEW_REFERRAL}>
            <PatientReferralList />
          </Tab.Pane>
        </Tab.Content>
      </Tab.Container>
      { !_.isEmpty(colorScheme) && customColorScheme(colorScheme) }
    </>
  );
};

Patient.propTypes = {
  translate: PropTypes.func
};

export default Patient;
