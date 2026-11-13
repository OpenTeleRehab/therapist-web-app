import React from 'react';
import { Navigate } from 'react-router-dom';
import PropTypes from 'prop-types';
import { useKeycloak } from '@react-keycloak/web';
import { useSelector } from 'react-redux';
import * as ROUTES from 'variables/routes';

const PrivateRoute = ({ children, path }) => {
  const { keycloak } = useKeycloak();
  const profile = useSelector((state) => state.auth.profile);

  if (keycloak.authenticated === false) {
    keycloak.login();
    return null;
  }

  if (path === ROUTES.CHAT_OR_CALL && !profile.chat_user_id) {
    return <Navigate to={ROUTES.DASHBOARD} />;
  }

  return children;
};

PrivateRoute.propTypes = {
  children: PropTypes.node,
  path: PropTypes.string
};

export default PrivateRoute;
