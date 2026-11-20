
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import CreateSession from "../../src/pages/CreateSession";
import useAuthSession from "../../src/hooks/useAuthSession";
import useEnrolledCourses from "../../src/hooks/useEnrolledCourses";
import { createStudySession } from "../../src/api/sessions";


// Mock the hooks and API so the tests don't depend on the real backend.

vi.mock("../../src/hooks/useAuthSession");
vi.mock("../../src/hooks/useEnrolledCourses");
vi.mock("../../src/api/sessions", () => ({
  createStudySession: vi.fn(),
}));


// Test data used by the UI tests. 

const fakeSession = {
  access_token: "test-access-token",
  user: {
    id: "22222222-2222-4222-8222-222222222222",
  },
};

const fakeCourse = {
  id: "11111111-1111-4111-8111-111111111111",
  code: "CSC 3100",
  subject: "CSC",
  number: "3100",
};

describe("Create Study Session UI", () => {
    
    // Reset mocks and provide a fake logged-in student and enrolled course before each test
    beforeEach(() => {
    vi.clearAllMocks();

    vi.mocked(useAuthSession).mockReturnValue({
      session: fakeSession as never,
      loading: false,
      error: "",
    });

    vi.mocked(useEnrolledCourses).mockReturnValue({
      courses: [fakeCourse],
      loading: false,
      error: "",
      reload: vi.fn(),
    });
  });



  it("shows and hides location fields when the student changes session format", async () => {
    const user = userEvent.setup();

    render(<CreateSession />);

    expect(
      screen.getByRole("heading", { name: "New study session" }),
    ).toBeInTheDocument();

    expect(screen.getByLabelText("Building")).toBeInTheDocument();
    expect(screen.getByLabelText("Room number")).toBeInTheDocument();

    await user.selectOptions(
      screen.getByRole("combobox", { name: "Format" }),
      "Virtual",
    );

    expect(screen.queryByLabelText("Building")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Room number")).not.toBeInTheDocument();

    await user.selectOptions(
      screen.getByRole("combobox", { name: "Format" }),
      "In person",
    );

    expect(screen.getByLabelText("Building")).toBeInTheDocument();
    expect(screen.getByLabelText("Room number")).toBeInTheDocument();
  });


 

  it("shows an error when the session cannot be posted", async () => {
    const user = userEvent.setup();

    vi.mocked(createStudySession).mockRejectedValue(
      new Error("Unable to create your session. Please try again."),
    );

    render(<CreateSession />);

    await user.selectOptions(
      screen.getByRole("combobox", { name: "Course" }),
      fakeCourse.id,
    );

    await user.type(
      screen.getByPlaceholderText("What will you study?"),
      "Operating Systems Review",
    );

    await user.type(screen.getByLabelText("Date"), "2099-12-31");

    await user.selectOptions(screen.getByRole("combobox", { name: "Hour" }), "2");
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Minute" }),
      "00",
    );
    await user.selectOptions(
      screen.getByRole("combobox", { name: "AM or PM" }),
      "PM",
    );

    await user.type(screen.getByPlaceholderText("e.g. Library"), "Library");
    await user.type(screen.getByPlaceholderText("e.g. 104"), "104");

    await user.click(screen.getByRole("button", { name: "Post session" }));

    expect(
      await screen.findByRole("alert"),
    ).toHaveTextContent("Unable to create your session. Please try again.");

    expect(createStudySession).toHaveBeenCalledTimes(1);
  });


 

  it("submits session details when the API successfully creates a session", async () => {
    const user = userEvent.setup();

    vi.mocked(createStudySession).mockResolvedValue(undefined as never);

    render(<CreateSession />);

    await user.selectOptions(
      screen.getByRole("combobox", { name: "Course" }),
      fakeCourse.id,
    );

    await user.type(
      screen.getByPlaceholderText("What will you study?"),
      "Operating Systems Review",
    );

    await user.type(screen.getByLabelText("Date"), "2099-12-31");

    await user.selectOptions(
      screen.getByRole("combobox", { name: "Hour" }),
      "2",
    );

    await user.selectOptions(
      screen.getByRole("combobox", { name: "Minute" }),
      "00",
    );

    await user.selectOptions(
      screen.getByRole("combobox", { name: "AM or PM" }),
      "PM",
    );

    await user.type(
      screen.getByPlaceholderText("e.g. Library"),
      "Library",
    );

    await user.type(
      screen.getByPlaceholderText("e.g. 104"),
      "104",
    );

    await user.click(
      screen.getByRole("button", { name: "Post session" }),
    );

    await waitFor(() => {
      expect(createStudySession).toHaveBeenCalledTimes(1);
    });

    expect(createStudySession).toHaveBeenCalledWith(
      fakeSession,
      expect.objectContaining({
        courseID: fakeCourse.id,
        title: "Operating Systems Review",
        topic: "Operating Systems Review",
        isVirtual: false,
        maxSize: 4,
        location: "Library, Room 104",
        description: null,
        startsAt: expect.any(String),
      }),
    );
  });

});

