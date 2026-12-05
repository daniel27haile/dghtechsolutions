import Course from '../models/Course';
import Enrollment from '../models/Enrollment';

/**
 * True when the user has an ACTIVE enrollment in any course whose lessons link
 * the given study resource. Used to unlock paid resources for enrolled learners
 * without duplicating purchase records.
 */
export async function hasCourseLinkedAccess(userId: any, resourceId: any): Promise<boolean> {
  if (!userId || !resourceId) return false;
  const courseIds = await Course.find({ 'curriculum.lessons.resourceId': resourceId }).distinct('_id');
  if (!courseIds.length) return false;
  return !!(await Enrollment.exists({ userId, courseId: { $in: courseIds }, status: 'ACTIVE' }));
}
