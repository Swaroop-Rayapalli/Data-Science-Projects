# Verification test for Resume Screening backend APIs and model loaders
import os
import sys

# Add current dir to path
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from app import (
    clean_text,
    extract_contact_info,
    extract_skills,
    predict_category_and_confidence,
    CATEGORIES
)

def run_tests():
    print("---------------------------------------------")
    print("Starting Resume Screening Backend Verifications...")
    print("---------------------------------------------")
    
    # 1. Test Text Cleaning
    raw_text = "Hello!! My name is John Doe. Email: john@test.com. Visit http://github.com/john for my code!"
    cleaned = clean_text(raw_text)
    print(f"Clean text test: '{cleaned}'")
    assert "john@test.com" not in cleaned  # Because url/emails/punctuation gets cleaned/split
    print("[PASS] Text cleaning completed successfully.")
    
    # 2. Test Information Extraction
    resume_text = """
    Johnathan Doe
    Phone: (123) 456-7890 | Email: john.doe@mail.com | GitHub: github.com/johndoe
    LinkedIn: linkedin.com/in/johnathan-doe-123
    
    Professional Summary:
    Experienced Software Engineer with a strong background in Python, Java, and Machine Learning.
    
    Skills:
    Python, Java, Git, Docker, Machine Learning, TensorFlow, SQL, Agile.
    """
    
    contact = extract_contact_info(resume_text)
    print("Contact extraction results:", contact)
    assert contact["email"] == "john.doe@mail.com"
    assert contact["phone"] == "(123) 456-7890"
    assert "linkedin.com/in/johnathan-doe-123" in contact["linkedin"]
    assert "github.com/johndoe" in contact["github"]
    print("[PASS] Contact details extraction completed successfully.")
    
    skills = extract_skills(resume_text)
    print("Extracted skills:", skills)
    assert "Python" in skills
    assert "Java" in skills
    assert "Git" in skills
    assert "Docker" in skills
    assert "SQL" in skills
    assert "TensorFlow" in skills
    assert "Machine Learning" in skills
    print("[PASS] Skills extraction completed successfully.")
    
    # 3. Test Model Classification
    # Let's check classification for an IT/developer resume
    it_resume = """
    Senior Software Developer
    Skills: Java, Spring Boot, MySQL, Python, JavaScript, CSS, HTML.
    Developed scalable microservices using Java and Spring Boot. Configured Docker container deployments.
    Managed PostgreSQL databases and SQL queries optimization. Worked in Agile scrum teams.
    """
    
    class_idx, category, confidence, prob_dist, word_weights = predict_category_and_confidence(it_resume)
    print(f"Prediction for IT resume: Category: '{category}', Confidence: {confidence*100:.2f}%")
    print("Top contributing words:", [w['word'] for w in word_weights[:5]])
    
    # Let's assert class index is in the categories mapping
    assert class_idx in CATEGORIES
    assert category in CATEGORIES.values()
    assert confidence > 0.0
    print("[PASS] Model categorization & explanation completed successfully.")

    # 4. Test Model Classification - Accountant
    acc_resume = """
    Certified Public Accountant
    Summary: 5+ years of experience in bookkeeping, auditing, tax filings, and corporate ledger management.
    Skills: QuickBooks, general ledger entries, payroll processing, tax returns, balance sheet reporting.
    Worked as an Accountant for a large retail firm managing invoices and monthly accounts closing.
    """
    class_idx_acc, category_acc, confidence_acc, _, word_weights_acc = predict_category_and_confidence(acc_resume)
    print(f"Prediction for Accounting resume: Category: '{category_acc}', Confidence: {confidence_acc*100:.2f}%")
    print("Top contributing words:", [w['word'] for w in word_weights_acc[:5]])
    
    assert category_acc == "Accountant"
    print("[PASS] Accountant classification matches expected category.")

    print("\n---------------------------------------------")
    print("ALL TESTS PASSED SUCCESSFULLY!")
    print("---------------------------------------------")

if __name__ == '__main__':
    run_tests()
