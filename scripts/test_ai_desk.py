import unittest
from unittest.mock import patch
import network_ai_engine as desk


class AIDeskTests(unittest.TestCase):
    def story(self, headline, snapshot):
        return dict(headline=headline, snapshot=snapshot, url="https://example.org/story",
                    source_name="Example", source_feed="https://example.org/ai/feed")

    def reject(self, headline, summary):
        with patch.object(desk, "story_is_fresh", return_value=True):
            return desk.is_bad_public_story(self.story(headline, summary), "ai")

    def test_repair_is_not_ai(self):
        self.assertTrue(self.reject("My smoke alarm expired", "Give the gift of repairability."))

    def test_generic_terms(self):
        self.assertTrue(self.reject("Apple faces safety lawsuit", "The company faces new regulation."))

    def test_summary_can_establish_relevance(self):
        self.assertFalse(self.reject("You will need to update your phone more often",
                                     "AI tools accelerate discovery of software flaws."))

    def test_study_is_not_an_organization(self):
        story = self.story("Study finds AI chatbots change medical advice when users push back",
                           "While AI chatbots can change their answers, the study tested user resistance.")
        for signal in (True, False):
            item = desk.enrich_story(story, "ai", signal)
            for field in ("url", "headline", "snapshot", "source_name"):
                self.assertEqual(item[field], story[field])
            self.assertEqual(item["key_data"], [])
            self.assertIn("first answer", item["why_it_matters"][0])
            self.assertTrue(item["what_to_watch"][0].endswith("?"))

    def test_no_generic_analysis(self):
        item = desk.enrich_story(self.story("New AI tools reach developers", "The release is available today."), "ai")
        self.assertFalse(item["why_it_matters"] or item["what_to_watch"] or item["editor_note"])

    def test_context_requires_specific_evidence(self):
        self.assertFalse(desk.ai_brief("AI data center opens", "No details yet.")["why_it_matters"])
        self.assertTrue(desk.ai_brief("AI data center opens", "Rated at 40 MW.")["why_it_matters"])
        self.assertTrue(desk.ai_brief("AI answers and publisher traffic", "How newsrooms measure clicks.")["what_to_watch"])
        self.assertTrue(desk.ai_brief("AI model benchmark scores", "Testing accuracy.")["what_to_watch"])


if __name__ == "__main__":
    unittest.main()
