import React from 'react';
import PropTypes from 'prop-types';
import { Badge, Button } from 'react-bootstrap';
import { BsX } from 'react-icons/bs';

const Chip = ({ variant = 'primary', label, onDelete }) => {
  return (
    <Badge className="chip" pill bg={variant}>
      {label}
      <Button variant="light" className="chip-clear" onClick={onDelete}>
        <BsX size={14}/>
      </Button>
    </Badge>
  );
};

Chip.propTypes = {
  variant: PropTypes.string,
  label: PropTypes.string,
  onDelete: PropTypes.func
};

export default Chip;
