import { ZodValidationException } from 'nestjs-zod';
import { z } from 'zod';
import { AllExceptionsFilter, describeIssue } from './all-exceptions.filter';

function hostWith(res: { status: jest.Mock; json: jest.Mock }) {
  return { switchToHttp: () => ({ getResponse: () => res }) } as any;
}

describe('describeIssue', () => {
  it('prefixes built-in messages with a readable field name', () => {
    const issue = z.object({ primaryColor: z.string() }).safeParse({ primaryColor: 1 }).error!.issues[0];
    expect(describeIssue(issue)).toMatch(/^Primary color: /);
  });

  it('numbers array items from 1', () => {
    const schema = z.object({ rsvpContacts: z.array(z.object({ phone: z.string().min(1, 'Phone is required.') })) });
    const issue = schema.safeParse({ rsvpContacts: [{ phone: '' }] }).error!.issues[0];
    expect(describeIssue(issue)).toBe('Rsvp contacts 1 phone: Phone is required.');
  });

  it('leaves custom (refine) messages as written', () => {
    const issue = z
      .object({ weddingDate: z.string().refine(() => false, "Wedding date can't be in the past.") })
      .safeParse({ weddingDate: 'x' }).error!.issues[0];
    expect(describeIssue(issue)).toBe("Wedding date can't be in the past.");
  });
});

describe('AllExceptionsFilter', () => {
  it('turns a zod validation failure into a 400 with a specific message', () => {
    const error = z.object({ weddingDate: z.string().refine(() => false, "Wedding date can't be in the past.") }).safeParse({ weddingDate: 'x' }).error!;
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    new AllExceptionsFilter().catch(new ZodValidationException(error), hostWith(res));
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ success: false, message: "Wedding date can't be in the past." }),
    );
  });
});
