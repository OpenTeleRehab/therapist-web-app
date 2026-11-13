import React from 'react';
import { Form } from 'react-bootstrap';
import PropTypes from 'prop-types';

// Replacement for react-bootstrap v1 `<Form.File custom>`: a file input that shows
// `label` (placeholder or selected file name) instead of the browser's own text.
const FileInput = ({ label, isInvalid, children, ...props }) => (
  <div className="file-input">
    <Form.Control type="file" className="file-input-control" isInvalid={isInvalid} {...props} />
    <div className={`form-control file-input-label text-truncate${isInvalid ? ' is-invalid' : ''}`}>
      {label}
    </div>
    {children}
  </div>
);

FileInput.propTypes = {
  label: PropTypes.node,
  isInvalid: PropTypes.bool,
  children: PropTypes.node
};

export default FileInput;
