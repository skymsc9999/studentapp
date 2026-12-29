export interface Student {
  id: number;
  name: string;
  email: string;
  grade: number;
}

export interface CreateStudentDto {
  name: string;
  email: string;
  grade: number;
}
