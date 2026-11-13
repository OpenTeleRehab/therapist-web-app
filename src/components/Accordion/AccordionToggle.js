import React from 'react';
import { useAccordionButton } from 'react-bootstrap';
import PropTypes from 'prop-types';

// Replacement for react-bootstrap v1 `Accordion.Toggle`, which was removed in v2.
const AccordionToggle = ({ as: Component = 'button', eventKey, onClick, children, ...props }) => {
  const handleClick = useAccordionButton(eventKey, onClick);

  return (
    <Component
      type={Component === 'button' ? 'button' : undefined}
      onClick={handleClick}
      {...props}
    >
      {children}
    </Component>
  );
};

AccordionToggle.propTypes = {
  as: PropTypes.elementType,
  eventKey: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  onClick: PropTypes.func,
  children: PropTypes.node
};

export default AccordionToggle;
