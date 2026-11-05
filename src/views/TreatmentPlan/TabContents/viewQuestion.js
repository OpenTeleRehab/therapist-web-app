import React, { useContext } from 'react';
import Dialog from 'components/Dialog';
import { useSelector } from 'react-redux';
import { getTranslate } from 'react-localize-redux';
import PropTypes from 'prop-types';
import 'react-phone-input-2/lib/style.css';
import { Accordion, AccordionContext, Badge, Card, Form } from 'react-bootstrap';
import AccordionToggle from 'components/Accordion/AccordionToggle';
import _ from 'lodash';
import { BsChevronDown, BsChevronRight } from 'react-icons/bs';

const ViewQuestion = ({ show, handleClose, questionnaire }) => {
  const localize = useSelector((state) => state.localize);
  const translate = getTranslate(localize);

  const answerValue = (questionId) => {
    const answer = questionnaire.answers.find(patientAnswer => patientAnswer.question_id === questionId);
    return answer ? answer.answer : '';
  };

  return (
    <Dialog
      show={show}
      size="lg"
      scrollable={true}
      title={questionnaire.title}
      onCancel={handleClose}
      cancelLabel={translate('common.close')}
    >
      <div className="d-flex flex-column mb-2">
        <span className="fw-bold">{translate('questionnaire.description')}</span>
        <span>{questionnaire.description}</span>
      </div>
      <div className="d-flex flex-column mb-3">
        <span className="fw-bold">{translate('questionnaire.number_of_question')}</span>
        <span>{questionnaire.questions.length}</span>
      </div>
      <div className="d-flex flex-column mb-3">
        <span className="fw-bold">{translate('questionnaire.total_score')}</span>
        <span>{questionnaire.score}</span>
      </div>
      {questionnaire.questions.map((question, index) => (
        <Accordion key={index}>
          <Card className="mb-3 question-card">
            <AccordionToggle as={Card.Header} eventKey={index + 1} className="card-header d-flex justify-content-between align-items-center">
              <h6 className="mb-0">{translate('questionnaire.question_number', { number: index + 1 })}</h6>
              <ContextAwareToggle eventKey={index + 1} />
            </AccordionToggle>
            <Accordion.Collapse eventKey={index + 1}>
              <Card.Body>
                { question.file &&
                  <img src={`${process.env.REACT_APP_ADMIN_API_BASE_URL}/file/${question.file.id}`} alt="..." className="img-thumbnail" loading="lazy"/>
                }
                <div>
                  {question.title}
                </div>
                <div>
                  {
                    question.type === 'checkbox' && (
                      question.answers.map((answer, index) => (
                        <div key={index}>
                          <Form.Check
                            inline
                            label={
                              <>
                                {answer.description}
                                {answer.value && (
                                  <Badge className="ms-2" pill bg="warning">{translate('question.answer_value')}: {answer.value}</Badge>
                                )}
                              </>
                            }
                            type='checkbox'
                            checked={ questionnaire.answers.find(patientAnswer => _.includes(patientAnswer.answer, answer.id))}
                            disabled
                          />
                        </div>
                      ))
                    )
                  }
                  {
                    question.type === 'multiple' && (
                      question.answers.map((answer, index) => (
                        <div key={index}>
                          <Form.Check
                            inline
                            label={
                              <>
                                {answer.description}
                                {answer.value && (
                                  <Badge className="ms-2" pill bg="warning">{translate('question.answer_value')}: {answer.value}</Badge>
                                )}
                              </>
                            }
                            type='radio'
                            checked={questionnaire.answers.find(patientAnswer => patientAnswer.answer === answer.id)}
                            disabled
                          />
                        </div>
                      ))
                    )
                  }
                  {
                    question.type === 'open-text' && (
                      <div className="ms-1">
                        <Form.Group className="mb-3" controlId='formValue'>
                          <Form.Control
                            disabled
                            as="textarea"
                            value={answerValue(question.id)}
                          />
                        </Form.Group>
                      </div>
                    )
                  }
                  {
                    question.type === 'open-number' && (
                      <div className="ms-1">
                        <Form.Group className="mb-3" controlId='formValue'>
                          <Form.Control
                            disabled
                            type="number"
                            value={answerValue(question.id)}
                          />
                        </Form.Group>
                        {question.answers.map((answer, index) => (
                          <div key={index}>
                            {answer.value && (
                              <Badge pill bg="warning">{translate('question.answer_value')}: {answer.value}</Badge>
                            )}
                            {answer.threshold && (
                              <Badge className="ms-1" pill bg="danger">{translate('question.answer_threshold')}: {answer.threshold}</Badge>
                            )}
                          </div>
                        ))}
                      </div>
                    )
                  }
                </div>
              </Card.Body>
            </Accordion.Collapse>
          </Card>
        </Accordion>
      ))
      }
    </Dialog>
  );
};

ViewQuestion.propTypes = {
  show: PropTypes.bool,
  handleClose: PropTypes.func,
  questionnaire: PropTypes.array
};

export default ViewQuestion;

const ContextAwareToggle = ({ eventKey }) => {
  const { activeEventKey: currentEventKey } = useContext(AccordionContext);

  // Toggles pass numeric keys while callers pass strings here, so compare as strings.
  if (currentEventKey != null && String(currentEventKey) === String(eventKey)) {
    return <BsChevronDown className="ms-auto" />;
  }

  return <BsChevronRight className="ms-auto" />;
};

ContextAwareToggle.propTypes = {
  eventKey: PropTypes.string
};
