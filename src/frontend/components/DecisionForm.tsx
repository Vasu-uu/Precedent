import React, { useState } from 'react';
import {
  Button,
  DatePicker,
  ErrorMessage,
  HelperMessage,
  Inline,
  Label,
  LoadingButton,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  ModalTitle,
  RequiredAsterisk,
  SectionMessage,
  Select,
  Stack,
  Text,
  TextArea,
  Textfield,
  UserPicker,
} from '@forge/react';
import type { Alternative, Decision } from '../../domain/decision';
import { LIMITS, type FieldErrors } from '../../domain/validateDecisionInput';
import type { DecisionFormValues, Outcome } from '../../shared/api';
import { todayIso } from '../formatDate';

interface Option {
  label: string;
  value: string;
}

export interface DecisionFormProps {
  heading: string;
  submitLabel: string;
  accountId: string;
  initial?: Partial<Pick<DecisionFormValues, 'title' | 'outcome' | 'rationale' | 'components' | 'labels' | 'quote'>>;
  componentOptions: string[];
  labelOptions: string[];
  quoteHelp: string;
  /** Shown above the form, for example the excerpt being confirmed. */
  context?: React.ReactNode;
  onSubmit: (values: DecisionFormValues) => Promise<Outcome<{ decision: Decision }>>;
  onSaved: (decision: Decision) => void;
  onClose: () => void;
}

const toOptions = (values: string[]): Option[] => values.map((value) => ({ label: value, value }));
const inputValue = (event: { target: { value?: unknown } }): string => String(event.target.value ?? '');

const EMPTY_ALTERNATIVE: Alternative = { option: '', whyNot: '' };

export function DecisionForm(props: DecisionFormProps) {
  const { heading, submitLabel, accountId, initial = {}, componentOptions, labelOptions, quoteHelp } = props;
  const [title, setTitle] = useState(initial.title ?? '');
  const [outcome, setOutcome] = useState(initial.outcome ?? '');
  const [rationale, setRationale] = useState(initial.rationale ?? '');
  const [alternatives, setAlternatives] = useState<Alternative[]>([EMPTY_ALTERNATIVE]);
  const [decidedOn, setDecidedOn] = useState(todayIso());
  const [owner, setOwner] = useState(accountId);
  const [components, setComponents] = useState<Option[]>(toOptions(initial.components ?? []));
  const [labels, setLabels] = useState<Option[]>(toOptions(initial.labels ?? []));
  const [quote, setQuote] = useState(initial.quote ?? '');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);

  const updateAlternative = (index: number, change: Partial<Alternative>) =>
    setAlternatives((current) => current.map((alt, i) => (i === index ? { ...alt, ...change } : alt)));

  async function submit() {
    setSaving(true);
    setFormError(undefined);
    try {
      const result = await props.onSubmit({
        title,
        outcome,
        rationale,
        alternatives,
        decidedOn,
        owner,
        components: components.map((o) => o.value),
        labels: labels.map((o) => o.value),
        quote,
      });
      if (result.ok) {
        props.onSaved(result.decision);
        return;
      }
      setErrors(result.fieldErrors ?? {});
      setFormError(result.message);
    } catch {
      setFormError("Couldn't save the decision. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal onClose={props.onClose} width="large" label={heading}>
      <ModalHeader>
        <ModalTitle>{heading}</ModalTitle>
      </ModalHeader>
      <ModalBody>
        <Stack space="space.200">
          {formError ? (
            <SectionMessage appearance="error">
              <Text>{formError}</Text>
            </SectionMessage>
          ) : null}

          {props.context}

          <Stack space="space.050">
            <Label labelFor="decision-title">
              Title
              <RequiredAsterisk />
            </Label>
            <Textfield
              id="decision-title"
              value={title}
              maxLength={LIMITS.title}
              isInvalid={Boolean(errors.title)}
              onChange={(e) => setTitle(inputValue(e))}
            />
            {errors.title ? (
              <ErrorMessage>{errors.title}</ErrorMessage>
            ) : (
              <HelperMessage>A short noun phrase, for example "Session storage in Postgres".</HelperMessage>
            )}
          </Stack>

          <Stack space="space.050">
            <Label labelFor="decision-outcome">
              Outcome
              <RequiredAsterisk />
            </Label>
            <TextArea
              id="decision-outcome"
              value={outcome}
              maxLength={LIMITS.outcome}
              minimumRows={2}
              isInvalid={Boolean(errors.outcome)}
              onChange={(e) => setOutcome(inputValue(e))}
            />
            {errors.outcome ? (
              <ErrorMessage>{errors.outcome}</ErrorMessage>
            ) : (
              <HelperMessage>One sentence: what was decided.</HelperMessage>
            )}
          </Stack>

          <Stack space="space.050">
            <Label labelFor="decision-rationale">
              Rationale
              <RequiredAsterisk />
            </Label>
            <TextArea
              id="decision-rationale"
              value={rationale}
              maxLength={LIMITS.rationale}
              minimumRows={3}
              isInvalid={Boolean(errors.rationale)}
              onChange={(e) => setRationale(inputValue(e))}
            />
            {errors.rationale ? (
              <ErrorMessage>{errors.rationale}</ErrorMessage>
            ) : (
              <HelperMessage>Why this option won.</HelperMessage>
            )}
          </Stack>

          <Stack space="space.100">
            <Text>Alternatives considered</Text>
            {alternatives.map((alt, index) => (
              <Inline key={index} space="space.100" alignBlock="end">
                <Stack space="space.050" grow="fill">
                  <Label labelFor={`alternative-option-${index}`}>Option</Label>
                  <Textfield
                    id={`alternative-option-${index}`}
                    value={alt.option}
                    maxLength={LIMITS.option}
                    onChange={(e) => updateAlternative(index, { option: inputValue(e) })}
                  />
                </Stack>
                <Stack space="space.050" grow="fill">
                  <Label labelFor={`alternative-why-not-${index}`}>Why not</Label>
                  <Textfield
                    id={`alternative-why-not-${index}`}
                    value={alt.whyNot}
                    maxLength={LIMITS.whyNot}
                    onChange={(e) => updateAlternative(index, { whyNot: inputValue(e) })}
                  />
                </Stack>
                <Button
                  appearance="subtle"
                  onClick={() => setAlternatives((current) => current.filter((_, i) => i !== index))}
                >
                  Remove
                </Button>
              </Inline>
            ))}
            {errors.alternatives ? <ErrorMessage>{errors.alternatives}</ErrorMessage> : null}
            {alternatives.length < LIMITS.alternatives ? (
              <Inline>
                <Button
                  appearance="subtle"
                  onClick={() => setAlternatives((current) => [...current, EMPTY_ALTERNATIVE])}
                >
                  Add alternative
                </Button>
              </Inline>
            ) : null}
          </Stack>

          <Inline space="space.200" shouldWrap>
            <Stack space="space.050">
              <Label labelFor="decision-date">
                Decided on
                <RequiredAsterisk />
              </Label>
              <DatePicker
                id="decision-date"
                value={decidedOn}
                maxDate={todayIso()}
                isInvalid={Boolean(errors.decidedOn)}
                onChange={(value) => setDecidedOn(value)}
              />
              {errors.decidedOn ? <ErrorMessage>{errors.decidedOn}</ErrorMessage> : null}
            </Stack>
            <Stack space="space.050">
              <UserPicker
                label="Owner"
                name="owner"
                isRequired
                defaultValue={accountId}
                onChange={(user) => setOwner(user?.id ?? '')}
              />
              {errors.owner ? <ErrorMessage>{errors.owner}</ErrorMessage> : null}
            </Stack>
          </Inline>

          {componentOptions.length > 0 || labelOptions.length > 0 ? (
            <Inline space="space.200" shouldWrap>
              {componentOptions.length > 0 ? (
                <Stack space="space.050" grow="fill">
                  <Label labelFor="decision-components">Components</Label>
                  <Select
                    id="decision-components"
                    isMulti
                    options={toOptions(componentOptions)}
                    value={components}
                    onChange={(selected: Option[]) => setComponents(selected ?? [])}
                  />
                </Stack>
              ) : null}
              {labelOptions.length > 0 ? (
                <Stack space="space.050" grow="fill">
                  <Label labelFor="decision-labels">Labels</Label>
                  <Select
                    id="decision-labels"
                    isMulti
                    options={toOptions(labelOptions)}
                    value={labels}
                    onChange={(selected: Option[]) => setLabels(selected ?? [])}
                  />
                </Stack>
              ) : null}
            </Inline>
          ) : null}
          {errors.scope ? <ErrorMessage>{errors.scope}</ErrorMessage> : null}

          <Stack space="space.050">
            <Label labelFor="decision-quote">Quote from the source</Label>
            <TextArea
              id="decision-quote"
              value={quote}
              maxLength={LIMITS.quote}
              minimumRows={2}
              isInvalid={Boolean(errors.sources)}
              onChange={(e) => setQuote(inputValue(e))}
            />
            {errors.sources ? (
              <ErrorMessage>{errors.sources}</ErrorMessage>
            ) : (
              <HelperMessage>{quoteHelp}</HelperMessage>
            )}
          </Stack>
        </Stack>
      </ModalBody>
      <ModalFooter>
        <Button appearance="subtle" onClick={props.onClose}>
          Cancel
        </Button>
        <LoadingButton appearance="primary" isLoading={saving} onClick={submit}>
          {submitLabel}
        </LoadingButton>
      </ModalFooter>
    </Modal>
  );
}
