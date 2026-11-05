import React from 'react';
import { Button } from 'react-bootstrap';
import { FaNotesMedical } from 'react-icons/fa';
import { Translate } from 'react-localize-redux';
import * as ROUTES from '../../../variables/routes';
import { useNavigate, useParams } from 'react-router-dom';

const CreateButton = () => {
  const { patientId } = useParams();
  const navigate = useNavigate();
  const handleOnClick = () => {
    navigate(ROUTES.TREATMENT_PLAN_CREATE_FOR_PATIENT.replace(':patientId', patientId));
  };

  return (
    <Button
      className={'ms-3'}
      variant="primary"
      onClick={handleOnClick}
    >
      <FaNotesMedical className="me-1" />
      <Translate id="patient.create_treatment" />
    </Button>
  );
};

export default CreateButton;
