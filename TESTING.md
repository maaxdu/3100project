
# Testing Documentation 


## 1. Testing Tools 

|Testing Level | Tools |
|---|---|
| Unit Testing | |
| System Testing | | 
| UI Testing | Vitest, React Testing Library | 

### UI Testing Tools

- **Vitest:** Executes the frontend tests.
- **React Testing Library:** Renders our React components and tests behavior.
- **Testing Library User Event:** Simulates user interactions such as selecting options, typing, and clicking buttons.
- **jsdom:** Provides a simulated browser environment for frontend tests.


## 2. Installation and Running Tests 

From the project root, install the project dependencies: 

```bash
npm install 
```

Run the tests from the project root: 

```bash
npm test
```

The frontend testing dependencies include Vitest, jsdom, React Testing Library, `@testing-library/user-event`, and `@testing-library/jest-dom`.
 

## 3. Testing Levels 


### UI Testing 

The UI tests focus on the Create Study Session feature and verify the following user story through user interactions and expected outcomes: 

**User Story**: 
As a signed-in student with an enrolled course, I want to create a study session and receive feedback about whether it was successfully posted. 

**Test A: Session Format Selection**
Verify that selecting Virtual hides the Building and Room number fields, while selecting In person displays them. 

**Test B: Failed Session Submission**
Verify that when the API rejects a session creation request, an error message is displayed to the student. 

**Test C: Successful Session Submission**
Verify that when a student submits a session, the API receives the expected session details. 

**Test File:**
packages/frontend/tests/ui/CreateSession.test.tsx


## 5. Test Environment and Data 


### UI Testing 

The UI tests use mock authentication session and enrolled course data. The session creation API is mocked to simulate successful and failed requests. The tests do not require a live backend, database, or external services. 


## 6. Limitations and Future Testing 

### UI Testing 

The UI tests currently focus on the Create Study Session form. They verify session format behavior, error handling, and the submission of session details.

Known limitations:

- UI tests use jsdom rather than a real browser.
- The session creation API is mocked, so these tests do not verify actual backend requests, database persistence, or end-to-end session creation.
- The successful submission test verifies the API call but does not verify the browser's actual navigation to the study-session feed.
- The tests do not verify the UI against a live backend or external services.


Future testing could include: 

- Testing additional form validation and invalid inputs.
- Expanding UI coverage to other student workflows. 

