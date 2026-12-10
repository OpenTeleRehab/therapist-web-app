import React, { useState, useEffect } from 'react';
import { useSelector } from 'react-redux';
import BackButton from '../Partials/backButton';
import Dialog from 'components/Dialog';
import { getTranslate } from 'react-localize-redux';
import settings from 'settings';
import { END_POINTS } from 'variables/endPoint';
import { useList } from 'hooks/useList';
import { useParams } from 'react-router-dom';
import moment from 'moment';
import QuestionRenderer from '../../../components/ScreeningQuestionnaire/QuestionRenderer';
import { useForm, FormProvider } from 'react-hook-form';
import { Button, ProgressBar } from 'react-bootstrap';
import { MdFactCheck, MdSummarize, MdTipsAndUpdates } from 'react-icons/md';
import useTranslate from 'hooks/useTranslate';
import PropTypes from 'prop-types';

const calculateScoreBySection = (section, answers) => {
  let totalScore = 0;

  section?.questions?.forEach((question) => {
    // Find answer for this question
    const answerObj = Array.isArray(answers)
      ? answers.find((answer) => answer.question_id === question.id)
      : null;

    if (!answerObj) return;

    const { answer } = answerObj;

    switch (question.question_type) {
      case 'radio':
      case 'checkbox': {
        const selectedOptionIds = Array.isArray(answer) ? answer : [answer];

        selectedOptionIds.forEach((optionId) => {
          const option = question.options.find((opt) => opt.id === Number(optionId));

          if (option && option.option_point) {
            totalScore += option.option_point;
          }
        });
        break;
      }

      case 'open-number': {
        const optionPoint = question.options?.[0]?.option_point;
        if (optionPoint && answer) {
          totalScore += Number(optionPoint);
        }
        break;
      }

      case 'rating': {
        if (answer) {
          totalScore += Number(answer);
        }
        break;
      }
      // Note, Open Text => No Score
      default:
        break;
    }
  });

  return totalScore;
};

const mapScore = (sectionTotalScore, actions) => {
  if (!actions) return null;
  const match = actions.find(
    (item) => sectionTotalScore >= item.from && sectionTotalScore <= item.to,
  );

  return match ? match.action_text : null;
};

const InterviewHistory = ({ patientId: propPatientId }) => {
  const { patientId: paramPatientId } = useParams();
  const patientId = propPatientId ?? paramPatientId;
  const localize = useSelector((state) => state.localize);
  const translate = getTranslate(localize);
  const [showDetail, setShowDetail] = useState(false);
  const [step, setStep] = useState(0);
  const { data: interviewHistories } = useList(END_POINTS.INTERVIEW_HISTORY, { user_id: patientId });
  const [interviewHistoryDetail, setInterviewHistoryDetail] = useState();
  const methods = useForm();
  const { reset } = methods;
  const currentQuestionnaire = interviewHistoryDetail?.questionnaire;
  const currentAnswers = interviewHistoryDetail?.answers;
  const currentSection = currentQuestionnaire?.sections[step];
  const totalScore = currentSection ? calculateScoreBySection(currentSection, JSON.parse(currentAnswers)) : 0;
  const actionText = currentSection ? mapScore(totalScore, currentSection.actions) : null;

  useEffect(() => {
    if (currentAnswers) {
      try {
        const parsedAnswers = Array.isArray(currentAnswers) ? currentAnswers : JSON.parse(currentAnswers);
        const formValues = {};
        parsedAnswers.forEach((ans) => {
          formValues[`question_${ans.question_id}`] = ans.answer;
        });
        reset(formValues);
      } catch (e) {
        console.error('Failed to parse answers', e);
      }
    }
  }, [currentAnswers, reset]);

  const handleNext = () => {
    if (step < currentQuestionnaire.sections.length - 1) {
      setStep(step + 1);
    }
  };

  const handleBack = () => {
    if (step > 0) {
      setStep(step - 1);
    }
  };

  const getSectionMaxScores = (section) => {
    const sectionMax = (section?.questions || [])?.reduce((sum, q) => {
      const options = q?.options || [];

      const points = options
        ?.map((o) => Number(o?.option_point ?? 0))
        ?.filter((n) => !Number.isNaN(n));

      let questionMax = 0;

      switch (q?.question_type) {
        case 'radio':
          questionMax = points.length ? Math.max(...points) : 0;
          break;

        case 'checkbox':
          questionMax = points.reduce((s, p) => s + (p > 0 ? p : 0), 0);
          break;

        case 'rating':
          questionMax = Number(q?.options?.[0]?.max ?? 0) || 0;
          break;

        case 'open-number':
          questionMax = Number(q?.options?.[0]?.option_point ?? 0);
          break;

        default:
          questionMax = points.length ? Math.max(...points) : 0;
          break;
      }

      return sum + questionMax;
    }, 0);

    return sectionMax;
  };

  const maxScore = currentSection ? getSectionMaxScores(currentSection) : 0;

  return (
    <>
      {!propPatientId && (
        <div className='mt-4 d-flex'>
          <h5>{translate('common.interview_history')}</h5>
          <BackButton />
        </div>
      )}
      <div className={!propPatientId ? 'mt-4' : ''}>
        {interviewHistories?.data?.length > 0
          ? interviewHistories?.data?.map((interviewHistory) => {
            const firstSection = interviewHistory.questionnaire?.sections?.[0];
            const actionPoint = firstSection
              ? mapScore(calculateScoreBySection(firstSection, JSON.parse(interviewHistory.answers)), firstSection.actions)
              : null;
            return (
              <div
                key={interviewHistory.id}
                onClick={() => {
                  setInterviewHistoryDetail(interviewHistory);
                  setShowDetail(true);
                  setStep(0);
                }}
                className="card p-3 mb-2"
                style={{ cursor: 'pointer' }}
              >
                <div className="d-flex justify-content-between align-items-baseline flex-wrap gap-2">
                  <span className="fw-bold">
                    {interviewHistory.questionnaire.title}
                  </span>
                  <small className="text-muted">
                    {moment(interviewHistory.created_at).format(settings.date_format)}
                  </small>
                </div>
                {actionPoint && (
                  <div className="mt-2">
                    <span className="badge bg-primary rounded-3 text-wrap text-start fw-normal lh-base px-3 py-1">
                      {actionPoint}
                    </span>
                  </div>
                )}
              </div>
            );
          })
          : <div className="d-flex justify-content-center align-items-center">
            <big className="text-muted">{translate('common.no_data')}</big>
          </div>
        }
      </div>

      <Dialog
        show={showDetail}
        title={currentQuestionnaire?.title}
        onCancel={() => setShowDetail(false)}
        cancelLabel={translate('common.close')}
      >
        <div style={{ maxHeight: '70vh', overflowY: 'auto', padding: '10px', overflowWrap: 'anywhere' }}>
          {currentSection && (
            <div>
              <h5 className="fw-bold mb-3">{currentSection?.title}</h5>
              <FormProvider {...methods}>
                {currentSection.questions.map((question) => (
                  <QuestionRenderer
                    key={question.id}
                    question={question}
                    disabled
                  />
                ))}
              </FormProvider>
              <div className="interview-summary mt-4">
                <div className="interview-summary__header">
                  <MdSummarize size={20} className="text-primary flex-shrink-0" aria-hidden />
                  <h6 className="fw-bold m-0">
                    {translate('phc.interview_summary_information')}
                  </h6>
                </div>
                <div className="interview-summary__body">
                  <div className="d-flex align-items-center gap-3">
                    <div className="interview-summary__icon">
                      <MdFactCheck size={22} className="text-primary" aria-hidden />
                    </div>
                    <span className="fw-semibold flex-grow-1">{currentSection.title}</span>
                    <span className="fw-bold text-nowrap">
                      {translate('common.interview_total_score_of_max_score', { total_score: totalScore, max_score: maxScore })}
                    </span>
                  </div>
                  {maxScore > 0 && (
                    <ProgressBar
                      now={Math.min(totalScore, maxScore)}
                      max={maxScore}
                      className="interview-summary__progress mt-3"
                      aria-label={currentSection.title}
                    />
                  )}
                  {actionText && (
                    <div className="interview-summary__action mt-3">
                      <MdTipsAndUpdates size={20} className="text-primary flex-shrink-0" aria-hidden />
                      <span>{actionText}</span>
                    </div>
                  )}
                </div>
              </div>
              <div className="d-flex justify-content-between align-items-center mt-4">
                <Button
                  variant="outline-dark"
                  disabled={step === 0}
                  onClick={handleBack}
                >
                  {translate('common.back')}
                </Button>
                <span className="fw-bold">
                  {step + 1} / {currentQuestionnaire?.sections?.length}
                </span>
                <Button
                  variant="primary"
                  disabled={step === currentQuestionnaire?.sections?.length - 1}
                  onClick={handleNext}
                >
                  {translate('common.next')}
                </Button>
              </div>
            </div>
          )}
        </div>
      </Dialog>
    </>
  );
};

export default InterviewHistory;

InterviewHistory.propTypes = {
  patientId: PropTypes.number,
};
