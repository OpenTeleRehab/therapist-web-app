import useDialog from 'components/V2/Dialog';
import DialogBody from 'components/V2/Dialog/DialogBody';
import DialogFooter from 'components/V2/Dialog/DialogFooter';
import Input from 'components/V2/Form/Input';
import useTranslate from 'hooks/useTranslate';
import { useUpdate } from 'hooks/useUpdate';
import { Button, Form } from 'react-bootstrap';
import { useForm } from 'react-hook-form';
import { END_POINTS } from 'variables/endPoint';
import useToast from 'components/V2/Toast';
import { useInvalidate } from 'hooks/useInvalidate';
import { useAppDispatch } from 'hooks/useAppDispatch';
import { showSpinner } from 'store/spinnerOverlay/actions';

type DeclineFormProps = {
  referralAssignmentId: number;
}

const DeclineForm = ({ referralAssignmentId }: DeclineFormProps) => {
  const t: any = useTranslate();
  const dispatch = useAppDispatch();
  const invalidate = useInvalidate();
  const { showToast } = useToast();
  const { closeDialog } = useDialog();
  const { mutate: declineReferral, isPending } = useUpdate(END_POINTS.PATIENT_REFERRAL_ASSIGNMENT);
  const { control, handleSubmit } = useForm();

  const onSubmit = handleSubmit(async (data) => {
    dispatch(showSpinner(true));
    declineReferral({ id: `${referralAssignmentId}/decline`, payload: data }, {
      onSettled: () => {
        dispatch(showSpinner(false));
      },
      onSuccess: (res) => {
        invalidate(END_POINTS.PATIENT_REFERRAL_ASSIGNMENT_COUNT);
        showToast({
          title: t('patient.referral.decline.title'),
          message: t(res.message),
        });
        closeDialog();
      }
    });
  });

  return (
    <Form onSubmit={onSubmit}>
      <DialogBody>
        <Input
          control={control}
          controlAs="textarea"
          name='reason'
          label={t('common.reason')}
          rules={{ required: t('error.field.required') }}
          rows={4}
        />
      </DialogBody>
      <DialogFooter>
        <Button type='submit' disabled={isPending}>{t('common.save')}</Button>
        <Button
          onClick={closeDialog}
          variant="outline-dark"
        >
          {t('common.cancel')}
        </Button>
      </DialogFooter>
    </Form>
  );
};

export default DeclineForm;
