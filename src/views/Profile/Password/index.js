import React, { useState } from 'react';
import { Form, Button, InputGroup, Row } from 'react-bootstrap';
import { getTranslate } from 'react-localize-redux';
import { useDispatch, useSelector } from 'react-redux';
import PropTypes from 'prop-types';
import { useLocation, useNavigate } from 'react-router-dom';
import * as ROUTES from 'variables/routes';
import { updatePassword } from 'store/auth/actions';
import validatePassword from '../../../utils/validatePassword';
import { FaEye, FaEyeSlash } from 'react-icons/fa';
import customColorScheme from '../../../utils/customColorScheme';
import _ from 'lodash';

const passwordLength = 8;
const Password = () => {
  const dispatch = useDispatch();
  const localize = useSelector((state) => state.localize);
  const { colorScheme } = useSelector(state => state.colorScheme);
  const translate = getTranslate(localize);
  const navigate = useNavigate();
  const location = useLocation();

  const [formFields, setFormFields] = useState({
    current_password: '',
    new_password: '',
    confirm_password: ''
  });
  const [passwordError, setPasswordError] = useState(false);
  const [newPasswordError, setNewPasswordError] = useState(false);
  const [newPasswordValidationError, setNewPasswordValidationError] = useState(false);
  const [newPasswordValidationExist, setNewPasswordValidationExit] = useState(false);
  const [confirmPasswordError, setConfirmPasswordError] = useState(false);
  const [confirmPasswordNotMatchError, setConfirmPasswordNotMatchError] = useState(false);
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const handleChange = e => {
    const { name, value } = e.target;
    setFormFields({ ...formFields, [name]: value });
  };

  const handleSave = () => {
    let canSave = true;

    if (formFields.current_password === '') {
      canSave = false;
      setPasswordError(true);
    } else {
      setPasswordError(false);
    }

    // eslint-disable-next-line no-self-compare
    if (formFields.new_password === '') {
      canSave = false;
      setNewPasswordError(true);
      setNewPasswordValidationExit(false);
      setNewPasswordValidationError(false);
    } else {
      setNewPasswordError(false);
      if (formFields.current_password === formFields.new_password) {
        canSave = false;
        setNewPasswordValidationExit(true);
        setNewPasswordValidationError(false);
      } else {
        setNewPasswordValidationExit(false);
        if (!validatePassword(formFields.new_password)) {
          canSave = false;
          setNewPasswordValidationError(true);
        } else {
          setNewPasswordValidationError(false);
        }
      }
    }

    if (formFields.confirm_password === '') {
      canSave = false;
      setConfirmPasswordNotMatchError(false);
      setConfirmPasswordError(true);
    } else {
      setConfirmPasswordError(false);
      if (formFields.confirm_password !== formFields.new_password) {
        canSave = false;
        setConfirmPasswordNotMatchError(true);
      } else {
        setConfirmPasswordNotMatchError(false);
      }
    }

    if (canSave) {
      dispatch(updatePassword(formFields))
        .then((result) => {
          if (result) {
            goBack();
          }
        });
    }
  };

  // Go back where the user came from; fall back to the dashboard when there is no in-app history (e.g. after a reload).
  const goBack = () => {
    if (location.key !== 'default') {
      navigate(-1);
    } else {
      navigate(ROUTES.DASHBOARD);
    }
  };

  const handleCancel = () => {
    goBack();
  };

  const handleFormSubmit = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSave();
    }
  };

  return (
    <>
      <Form className="mt-4" onKeyPress={(e) => handleFormSubmit(e)}>
        <Row className="gx-2">
          <Form.Group className="mb-3 col-sm-4 md-4" controlId="formCurrentPassword">
            <Form.Label>{translate('profile.current_password')}</Form.Label>
            <InputGroup className="mb-3" hasValidation>
              <Form.Control
                type={showCurrentPassword ? 'text' : 'password'}
                name="current_password"
                onChange={handleChange}
                isInvalid={passwordError}
              />
              <Button
                className="show-hide-password-btn"
                variant="light"
                onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                onKeyPress={(event) => event.key === 'Enter' && setShowCurrentPassword(!showCurrentPassword)}
              >
                {showCurrentPassword ? <FaEyeSlash size={20} /> : <FaEye size={20}/>}
              </Button>
              <Form.Control.Feedback type="invalid">
                {translate('error.current_password')}
              </Form.Control.Feedback>
            </InputGroup>
          </Form.Group>
        </Row>
        <Row className="gx-2">
          <Form.Group className="mb-3 col-sm-4 md-4" controlId="formNewPassword">
            <Form.Label>{translate('profile.new_password')}</Form.Label>
            <InputGroup className="mb-3" hasValidation>
              <Form.Control
                type={showNewPassword ? 'text' : 'password'}
                name="new_password"
                onChange={handleChange}
                isInvalid={newPasswordError || newPasswordValidationError || newPasswordValidationExist}
              />
              <Button
                className="show-hide-password-btn"
                variant="light"
                onClick={() => setShowNewPassword(!showNewPassword)}
                onKeyPress={(event) => event.key === 'Enter' && setShowNewPassword(!showNewPassword)}
              >
                {showNewPassword ? <FaEyeSlash size={20} /> : <FaEye size={20}/>}
              </Button>
              <Form.Control.Feedback type="invalid">
                {newPasswordError && translate('error.new_password')}
                {newPasswordValidationError && translate('error.new_password_validation', { passwordLength })}
                {newPasswordValidationExist && translate('error.new_password_validation_exist')}
              </Form.Control.Feedback>
            </InputGroup>
          </Form.Group>
        </Row>
        <Row className="gx-2">
          <Form.Group className="mb-3 col-sm-4 md-4" controlId="formConfirmNewPassword">
            <Form.Label>{translate('profile.confirm_new_password')}</Form.Label>
            <InputGroup className="mb-3" hasValidation>
              <Form.Control
                type={showConfirmPassword ? 'text' : 'password'}
                name="confirm_password"
                onChange={handleChange}
                isInvalid={confirmPasswordError || confirmPasswordNotMatchError }
              />
              <Button
                className="show-hide-password-btn"
                variant="light"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                onKeyPress={(event) => event.key === 'Enter' && setShowConfirmPassword(!showConfirmPassword)}
              >
                {showConfirmPassword ? <FaEyeSlash size={20} /> : <FaEye size={20}/>}
              </Button>
              <Form.Control.Feedback type="invalid">
                {confirmPasswordError && translate('error.confirm_password')}
                {confirmPasswordNotMatchError && translate('error.confirm_password_not_match')}
              </Form.Control.Feedback>
            </InputGroup>
          </Form.Group>
        </Row>

        <div className="d-flex">
          <Button
            onClick={handleSave}
            disabled={!formFields.current_password && !formFields.new_password && !formFields.confirm_password}
          >
            {translate('common.save')}
          </Button>
          <Button
            className="ms-2"
            variant="outline-dark"
            onClick={handleCancel}
          >
            {translate('common.cancel')}
          </Button>
        </div>
      </Form>
      { !_.isEmpty(colorScheme) && customColorScheme(colorScheme) }
    </>
  );
};

Password.propTypes = {
  handleEditPwd: PropTypes.func
};

export default Password;
