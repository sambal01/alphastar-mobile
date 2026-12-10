export const passwordRules = [
  {
    id: "length",
    label: "8 characters minimum",
    test: (value: string) => value.length >= 8,
  },
  {
    id: "number",
    label: "At least one number",
    test: (value: string) => /\d/.test(value),
  },
  {
    id: "mixed-case",
    label: "Upper & lowercase letters",
    test: (value: string) => /[a-z]/.test(value) && /[A-Z]/.test(value),
  },
  {
    id: "special",
    label: "At least one special character",
    test: (value: string) => /[^A-Za-z0-9]/.test(value),
  },
];

export function passwordChecks(password: string, confirmation: string) {
  return [
    ...passwordRules.map(({ id, label, test }) => ({ id, label, met: test(password) })),
    { id: "match", label: "Passwords match", met: password.length > 0 && password === confirmation },
  ];
}
