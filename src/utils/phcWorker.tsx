import { Fragment } from 'react';

// Returns React nodes (not an HTML string) so names are escaped when rendered.
export const renderLeadAndSupplementPhcWorkers = (profileId: number, leadAndSupplementPhcWorkers: any[], translate: any) =>
  leadAndSupplementPhcWorkers.map((phcWorker, index) => {
    const name = translate('common.user.full_name', { lastName: phcWorker.last_name, firstName: phcWorker.first_name });

    return (
      <Fragment key={phcWorker.id}>
        {index > 0 && ', '}
        {phcWorker.id === profileId ? <b>{name}</b> : name}
      </Fragment>
    );
  });
