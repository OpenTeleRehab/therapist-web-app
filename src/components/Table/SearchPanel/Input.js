import React from 'react';
import { Form } from 'react-bootstrap';
import { withLocalize } from 'react-localize-redux';
import PropTypes from 'prop-types';

const Input = ({ onValueChange, value, translate }) => {
  const handleSubmit = (e) => {
    e.preventDefault();
    e.stopPropagation();
    return true;
  };

  return (
    <Form className="d-flex align-items-center" onSubmit={handleSubmit}>
      <Form.Control
        className="me-2 w-auto"
        name="search"
        onChange={(e) => onValueChange(e.target.value)}
        value={value}
        placeholder={translate('common.search.placeholder')}
        aria-label="Search"
      />
    </Form>
  );
};

Input.propTypes = {
  value: PropTypes.any,
  onValueChange: PropTypes.func.isRequired,
  translate: PropTypes.func
};

export default withLocalize(Input);
