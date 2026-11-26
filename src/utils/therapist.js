import _ from 'lodash';
import React, { Fragment } from 'react';

export const getChatRooms = (id, therapists) => {
  const therapist = _.findLast(therapists, { id });

  return therapist ? therapist.chat_rooms : '';
};

// Returns React nodes (not an HTML string) so names are escaped when rendered.
export const renderLeadAndSupplementTherapists = (profileId, therapists = [], translate) =>
  therapists.map((therapist, index) => {
    const name = translate('common.user.full_name', { lastName: therapist.last_name, firstName: therapist.first_name });

    return (
      <Fragment key={therapist.id}>
        {index > 0 && ', '}
        {therapist.id === profileId ? <b>{name}</b> : name}
      </Fragment>
    );
  });
