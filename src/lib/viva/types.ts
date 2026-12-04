export interface Chapter {
  chapter_no: number;
  chapter: string;
  topics: string[];
}

export interface VivaQuestion {
  id: number;
  chapter: string;
  chapter_no: number;
  topic: string;
  question: string;
  answer?: string;
  diagram_required: boolean;
}

export interface QuestionResult {
  question_id: number;
  question: string;
  topic?: string | null;
  student_answer: string;
  score: number;
  is_correct: boolean;
  status?: "correct" | "partially_correct" | "incorrect";
  feedback: string;
  grader?: "llm" | "keywords" | "rules";
  follow_up?: string | null;
  follow_up_answer?: string | null;
  score_before_follow_up?: number | null;
}

export interface Evaluation {
  overall_score: number;
  overall_feedback: string;
  total_questions: number;
  correct_count: number;
  questions: QuestionResult[];
}
